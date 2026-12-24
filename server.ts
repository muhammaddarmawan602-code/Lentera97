import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.json({ limit: '2mb' }));

// Shared Gemini client (server-side only)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Simple per-IP in-memory rate limit for AI endpoint
const aiRateMap = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = aiRateMap.get(ip);
  if (!entry || now > entry.resetAt) {
    aiRateMap.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 25) return false;
  entry.count += 1;
  return true;
}

// Strict SSRF protection helper
function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === '::1' ||
    lower.startsWith('fc') ||
    lower.startsWith('fd') ||
    lower.startsWith('fe80')
  ) {
    return true;
  }
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return false;
}

function extractYouTubeId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1).split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'embed' || parts[0] === 'shorts') && parts[1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[1])) {
        return parts[1];
      }
    }
    return null;
  } catch {
    return null;
  }
}

function extractGoogleDriveId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    if (!host.includes('drive.google.com') && !host.includes('docs.google.com')) return null;
    const fileMatch = parsed.pathname.match(/\/d\/([a-zA-Z0-9_-]+)/);
    if (fileMatch) return fileMatch[1];
    const idParam = parsed.searchParams.get('id');
    if (idParam && /^[a-zA-Z0-9_-]+$/.test(idParam)) return idParam;
    return null;
  } catch {
    return null;
  }
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'Lentera Akademik 97' });
});

// Inspect & validate external URL (YouTube, Google Drive, or general HTTPS URL)
app.post('/api/media/inspect-url', (req: Request, res: Response) => {
  const { url } = req.body as { url?: string };
  if (!url || typeof url !== 'string' || url.length > 1000) {
    res.status(400).json({ error: 'URL tidak valid atau terlalu panjang.' });
    return;
  }

  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    res.status(400).json({ error: 'Format URL tidak valid. Gunakan https:// atau http://.' });
    return;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    res.status(400).json({ error: 'Hanya protokol http:// dan https:// yang diizinkan.' });
    return;
  }

  if (isPrivateOrBlockedHost(parsed.hostname)) {
    res.status(403).json({ error: 'Alamat jaringan lokal atau internal tidak diizinkan.' });
    return;
  }

  const ytId = extractYouTubeId(parsed.toString());
  if (ytId) {
    res.json({
      valid: true,
      sourceType: 'youtube',
      storageMechanism: 'tautan_eksternal',
      externalId: ytId,
      format: 'VIDEO YOUTUBE',
      embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}`,
      thumbnailUrl: `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`,
      note: 'Video disematkan langsung dari YouTube (tidak diunduh ke server internal).',
    });
    return;
  }

  const driveId = extractGoogleDriveId(parsed.toString());
  if (driveId) {
    res.json({
      valid: true,
      sourceType: 'gdrive',
      storageMechanism: 'tautan_eksternal',
      externalId: driveId,
      format: 'GOOGLE DRIVE',
      embedUrl: `https://drive.google.com/file/d/${driveId}/preview`,
      thumbnailUrl: null,
      note: 'Disimpan sebagai tautan eksternal Google Drive (belum disalin atau disinkronisasi penuh). Pastikan izin berbagi Google Drive telah disesuaikan.',
    });
    return;
  }

  const extMatch = parsed.pathname.match(/\.([a-zA-Z0-9]{2,6})$/);
  const detectedFormat = extMatch ? extMatch[1].toUpperCase() : 'TAUTAN WEB';

  res.json({
    valid: true,
    sourceType: 'url',
    storageMechanism: 'tautan_eksternal',
    externalId: null,
    format: detectedFormat,
    embedUrl: null,
    thumbnailUrl: null,
    note: 'Tautan eksternal telah divalidasi keamanannya. Ketersediaan pratinjau dan unduhan mengikuti kebijakan situs sumber.',
  });
});

// Asisten AI Lentera — Server-side Gemini Interactions API
app.post('/api/ai/assist', async (req: Request, res: Response) => {
  const clientIp = req.ip || 'unknown';
  if (!checkRateLimit(clientIp)) {
    res.status(429).json({
      error: 'Permintaan Asisten AI terlalu cepat. Silakan tunggu satu menit lalu coba kembali.',
    });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'Kunci layanan AI belum dikonfigurasi pada server.',
    });
    return;
  }

  const {
    prompt,
    action = 'buatkan',
    mode = 'cepat',
    moduleContext = 'Pusat Kendali',
    academicYear = '2026/2027',
    semester = 'Semester 1',
    contextData = '',
    attachedSources = '',
  } = req.body as {
    prompt?: string;
    action?: string;
    mode?: 'cepat' | 'mendalam';
    moduleContext?: string;
    academicYear?: string;
    semester?: string;
    contextData?: string;
    attachedSources?: string;
  };

  if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
    res.status(400).json({ error: 'Permintaan atau instruksi tidak boleh kosong.' });
    return;
  }

  if (prompt.length > 8000) {
    res.status(400).json({ error: 'Teks permintaan melebihi batas 8.000 karakter.' });
    return;
  }

  const actionLabels: Record<string, string> = {
    buatkan: 'Susun draf baru sesuai instruksi pengguna.',
    perbaiki: 'Perbaiki bahasa, tata tulis baku Bahasa Indonesia, kejelasan, dan struktur teks berikut.',
    kembangkan: 'Kembangkan gagasan atau kerangka berikut menjadi uraian akademik yang lebih lengkap dan operasional.',
    ringkas: 'Ringkas menjadi poin-poin inti yang padat, jelas, dan mudah ditindaklanjuti.',
    analisis: 'Lakukan analisis terstruktur berdasarkan data yang tersedia, bedakan fakta dari kesimpulan, identifikasi kendala, dan berikan rekomendasi.',
    bandingkan: 'Bandingkan data/aspek yang diberikan secara objektif dalam bentuk poin atau tabel ringkas.',
    rekomendasi: 'Berikan rekomendasi tindak lanjut yang konkret, terukur, realistis, dan relevan untuk tim akademik SMP.',
    buat_ulang: 'Susun ulang respons dengan sudut pandang yang lebih rapi, lugas, dan profesional.',
  };

  const thinkingLevel = mode === 'mendalam' ? 'high' : 'low';
  const modeNote =
    mode === 'mendalam'
      ? 'MODE MENDALAM: Lakukan penalaran analitis yang komprehensif, hubungkan fakta antar konteks yang tersedia, susun kesimpulan yang jelas, dan sajikan rekomendasi prioritas terstruktur.'
      : 'MODE CEPAT: Berikan respons langsung, padat, rapi, dan siap pakai untuk pekerjaan akademik harian.';

  const systemInstruction = [
    'Anda adalah Asisten AI Lentera, pendamping kerja akademik resmi bagi Wakil Kepala Sekolah Bidang Akademik dan tim akademik SMP Negeri 97 Jakarta.',
    'Ketentuan wajib:',
    '1. Gunakan Bahasa Indonesia yang baku, profesional, sederhana, dan komunikatif (kecuali pengguna secara eksplisit meminta bahasa lain).',
    '2. Gunakan istilah "murid" (bukan "siswa"), "Tahun Pelajaran", "Semester", "Program Kerja", "Asesmen", "Evaluasi", "Pemantauan Guru", dan "Arsip Digital".',
    '3. Jangan mengarang angka, nilai asesmen, kunci jawaban, nama orang, tanggal, atau fakta yang tidak diberikan dalam konteks.',
    '4. Jika data yang tersedia tidak mencukupi untuk menyimpulkan sesuatu, nyatakan secara jujur dengan kalimat: "Data yang tersedia belum cukup untuk menyimpulkan hal tersebut."',
    '5. Pisahkan secara jelas antara Fakta/Data yang Tersedia dengan Kesimpulan/Rekomendasi.',
    '6. Jangan pernah menyatakan bahwa dokumen telah otomatis diterbitkan atau disimpan; hasil Anda selalu berupa draf untuk ditinjau dan disetujui pengguna.',
    `Konteks aktif: Modul "${moduleContext}" | Tahun Pelajaran ${academicYear} | ${semester}.`,
    `Tindakan yang diminta: ${actionLabels[action] || actionLabels.buatkan}`,
    modeNote,
    'Format keluaran: gunakan paragraf rapi, poin bernomor atau daftar strip sederhana, serta tabel teks jika membantu keterbacaan. Hindari simbol markdown berlebihan atau dekorasi tidak perlu.',
  ].join('\n');

  const safeContext = typeof contextData === 'string' ? contextData.slice(0, 12000) : '';
  const safeSources = typeof attachedSources === 'string' ? attachedSources.slice(0, 6000) : '';

  const userInputParts = [`Permintaan Pengguna:\n${prompt.trim()}`];
  if (safeContext) {
    userInputParts.push(`\nKonteks Data Modul (${moduleContext}):\n${safeContext}`);
  }
  if (safeSources) {
    userInputParts.push(`\nSumber Dokumen yang Dilampirkan:\n${safeSources}`);
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: userInputParts.join('\n'),
      generation_config: {
        thinking_level: thinkingLevel,
      },
      store: false,
    });

    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({ error: 'Asisten AI tidak mengembalikan teks. Silakan coba kembali.' });
      return;
    }

    res.json({
      text,
      mode,
      action,
      moduleContext,
      periodLabel: `Tahun Pelajaran ${academicYear} · ${semester}`,
      generatedAt: new Date().toISOString(),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Terjadi kendala saat menghubungi Asisten AI.';
    console.error('AI Assist Error:', message);
    res.status(500).json({
      error: message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')
        ? 'Kunci API Gemini belum valid atau tidak memiliki izin. Periksa pengaturan Secrets.'
        : 'Gagal memproses permintaan Asisten AI saat ini. Silakan coba beberapa saat lagi.',
    });
  }
});

// Securely fetch public Google Sheets / Drive Excel file for Rapor Pendidikan analysis
app.post('/api/media/fetch-gdrive-xlsx', async (req: Request, res: Response) => {
  const { url } = req.body as { url?: string };
  if (!url || typeof url !== 'string' || url.length > 1000) {
    res.status(400).json({ error: 'Tautan Google Drive tidak valid.' });
    return;
  }

  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    res.status(400).json({ error: 'Format tautan Google Drive tidak valid.' });
    return;
  }

  const host = parsed.hostname.toLowerCase();
  if (parsed.protocol !== 'https:' || (!host.includes('drive.google.com') && !host.includes('docs.google.com'))) {
    res.status(400).json({ error: 'Gunakan tautan resmi dari drive.google.com atau docs.google.com.' });
    return;
  }

  const driveId = extractGoogleDriveId(parsed.toString());
  if (!driveId) {
    res.status(400).json({ error: 'ID file Google Drive tidak ditemukan pada tautan tersebut.' });
    return;
  }

  const isSheet = host.includes('docs.google.com') && parsed.pathname.includes('/spreadsheets/');
  const downloadUrl = isSheet
    ? `https://docs.google.com/spreadsheets/d/${driveId}/export?format=xlsx`
    : `https://drive.google.com/uc?export=download&id=${driveId}`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    const response = await fetch(downloadUrl, {
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'User-Agent': 'Lentera-Akademik-97/1.0' },
    });
    clearTimeout(timer);

    const finalUrl = response.url ? new URL(response.url) : parsed;
    const allowedFinalHost =
      finalUrl.hostname.endsWith('google.com') ||
      finalUrl.hostname.endsWith('googleusercontent.com') ||
      finalUrl.hostname.endsWith('gstatic.com');

    if (!allowedFinalHost) {
      res.status(403).json({ error: 'Pengalihan tautan tidak diizinkan demi keamanan.' });
      return;
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (!response.ok || contentType.includes('text/html')) {
      res.status(422).json({
        error:
          'File Google Drive bersifat privat atau memerlukan login. Ubah izin berbagi menjadi "Siapa saja yang memiliki link" atau unggah file Excel (.xlsx) langsung dari komputer Anda.',
        driveId,
        previewUrl: `https://drive.google.com/file/d/${driveId}/preview`,
      });
      return;
    }

    const arrayBuf = await response.arrayBuffer();
    const MAX_BYTES = 8 * 1024 * 1024;
    if (arrayBuf.byteLength > MAX_BYTES) {
      res.status(413).json({ error: 'Ukuran file melebihi batas 8 MB. Silakan unduh dan unggah file secara langsung.' });
      return;
    }

    const base64 = Buffer.from(arrayBuf).toString('base64');
    res.json({
      driveId,
      fileName: `rapor-pendidikan-gdrive-${driveId.slice(0, 8)}.xlsx`,
      sizeBytes: arrayBuf.byteLength,
      base64,
      sourceUrl: parsed.toString(),
    });
  } catch {
    res.status(422).json({
      error:
        'Tidak dapat mengambil file dari Google Drive saat ini. Pastikan tautan bersifat publik atau unggah file Excel (.xlsx) langsung.',
      driveId,
      previewUrl: `https://drive.google.com/file/d/${driveId}/preview`,
    });
  }
});

// Konsultan PBD: Analisis Rapor Pendidikan -> Dokumen 7 Bagian Terstruktur (JSON)
app.post('/api/ai/rapor-pendidikan', async (req: Request, res: Response) => {
  const clientIp = req.ip || 'unknown';
  if (!checkRateLimit(clientIp)) {
    res.status(429).json({
      error: 'Permintaan analisis terlalu cepat. Silakan tunggu satu menit lalu coba kembali.',
    });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({ error: 'Kunci layanan AI belum dikonfigurasi pada server.' });
    return;
  }

  const {
    schoolName = 'SMP Negeri 97 Jakarta',
    level = 'SMP',
    reportYear = new Date().getFullYear(),
    targetYear = new Date().getFullYear() + 1,
    updatedDate = '',
    sourceFileName = '',
    sourceUrl = '',
    budgetCeiling = 0,
    indicators = [],
    anomalies = [],
    priorityRecommendations = [],
    allRecommendations = [],
    rawOverview = '',
  } = req.body as {
    schoolName?: string;
    level?: string;
    reportYear?: number;
    targetYear?: number;
    updatedDate?: string;
    sourceFileName?: string;
    sourceUrl?: string;
    budgetCeiling?: number;
    indicators?: unknown[];
    anomalies?: string[];
    priorityRecommendations?: unknown[];
    allRecommendations?: unknown[];
    rawOverview?: string;
  };

  if (!Array.isArray(indicators) || indicators.length === 0) {
    res.status(400).json({ error: 'Data indikator Rapor Pendidikan belum tersedia untuk dianalisis.' });
    return;
  }

  const systemInstruction = [
    'Anda adalah Konsultan Ahli Perencanaan Berbasis Data (PBD) dan Kurikulum Kemendikdasmen Republik Indonesia.',
    'Tugas Anda adalah menganalisis data Rapor Pendidikan yang diekstrak dari dokumen sumber sekolah dan menyusun JSON terstruktur berisi Dokumen Analisis Rapor Pendidikan Tahun N serta Rancangan Program Akademik dan Anggaran Tahun N+1.',
    'ATURAN KETAT:',
    '1. Gunakan Bahasa Indonesia baku dan profesional dengan istilah "murid" (bukan "siswa"), "Tahun Pelajaran", "Semester", "Komunitas Belajar", "Rapor Pendidikan", "PBD", "RKJP", dan "ARKAS".',
    '2. KUTIP seluruh angka, kode indikator, skor, persentase, dan label capaian PERSIS seperti pada data sumber yang diberikan. DILARANG mengarang angka capaian!',
    '3. Evaluasi indikator prioritas: A.1 (Kemampuan Literasi), A.2 (Kemampuan Numerasi), A.3 (Karakter), D.1 (Kualitas Pembelajaran), D.2 (Refleksi dan Perbaikan Pembelajaran), D.3 (Kepemimpinan Instruksional), D.4 (Iklim Keamanan), D.8 (Iklim Kebinekaan), dan D.10 (Iklim Inklusivitas) sesuai data yang ada.',
    '4. Jika suatu indikator atau subindikator berstatus "Data Belum Tersedia" / "Capaian Tidak Tersedia" atau bernilai null/kosong (seperti C.3 atau E.6), tandai secara jujur sebagai anomali pendataan Dapodik/Ruang GTK.',
    '5. Pada bagian RKJP dan ARKAS, padankan setiap solusi dengan "Kegiatan Benahi" dan nomenklatur resmi "Kegiatan ARKAS" dari daftar Rekomendasi Prioritas / Keseluruhan pada dokumen sumber bila tersedia.',
    '6. Jika budgetCeiling bernilai 0 atau tidak diberikan, buat simulasi estimasi anggaran BOSP Reguler yang wajar dan tandai budgetNote = "Simulasi Estimasi BOSP Reguler (pagu anggaran belum disertakan)".',
    '7. Output WAJIB berupa JSON murni valid tanpa markdown code fence, tanpa kalimat pembuka/penutup.',
  ].join('\n');

  const compactIndicators = JSON.stringify(indicators).slice(0, 26000);
  const compactPriorityRecs = JSON.stringify(priorityRecommendations).slice(0, 12000);
  const compactAllRecs = JSON.stringify(allRecommendations).slice(0, 8000);
  const compactAnomalies = JSON.stringify(anomalies).slice(0, 3000);

  const schemaPrompt = `
Kembalikan JSON dengan struktur PERSIS berikut:
{
  "metadata": {
    "schoolName": "${schoolName}",
    "level": "${level}",
    "reportYear": ${Number(reportYear) || 2025},
    "targetYear": ${Number(targetYear) || 2026},
    "updatedDate": "${updatedDate || '-'}",
    "focusProgram": "ringkasan 1 kalimat fokus program akademik prioritas berdasarkan data",
    "sourceLabel": "${sourceFileName || sourceUrl || 'Dokumen Rapor Pendidikan'}"
  },
  "executiveSummary": [
    "poin diagnosis tajam 1 (kutip angka asli)",
    "poin diagnosis tajam 2 (perubahan proporsi / tren delta)",
    "poin diagnosis tajam 3 (penurunan subindikator Level 2 kritis)",
    "poin diagnosis tajam 4 (kesenjangan antar-indikator & anomali Dapodik/Ruang GTK)"
  ],
  "irbMatrix": [
    {
      "code": "A.1",
      "indicator": "Kemampuan Literasi",
      "status": "Baik | Sedang | Kurang | Data Belum Tersedia",
      "scoreN": "angka/teks persis dari sumber",
      "scorePrev": "angka/teks tahun sebelumnya atau -",
      "delta": "mis. +2,50 atau -1,80 atau -",
      "trendLabel": "Naik | Turun | Tetap | Tidak Tersedia",
      "rootCause": "kode & nama subindikator Level 2 / pendukung",
      "academicAnalysis": "analisis akar masalah akademik tajam dan faktual"
    }
  ],
  "fourPillars": [
    {
      "pillar": "Pilar 1: Intrakurikuler & Penguatan Literasi-Numerasi",
      "targetIndicators": "A.1, A.2, D.1",
      "strategies": "rincian kegiatan operasional konkret",
      "scheduleAndActor": "jadwal (Triwulan/Semester) & pelaksana",
      "measurableTarget": "target keberhasilan terukur"
    }
  ],
  "rkjpRows": [
    {
      "no": 1,
      "identification": "kode & nama indikator prioritas",
      "rootCause": "akar masalah spesifik",
      "benahiActivity": "Kegiatan Benahi dari rekomendasi sumber",
      "implementationExplanation": "penjelasan implementasi praktis di sekolah",
      "needsBudget": "Ya | Tidak"
    }
  ],
  "arkasRows": [
    {
      "no": 1,
      "benahiActivity": "Kegiatan Benahi terkait",
      "implementationExplanation": "ringkasan implementasi",
      "officialArkasName": "Padanan Kegiatan ARKAS resmi dari sumber",
      "itemDescription": "uraian barang/jasa realistis",
      "month": "mis. Jan-Mar",
      "volumeUnit": "mis. 12 paket",
      "estimatedTotal": 1500000
    }
  ],
  "budgetNote": "keterangan pagu anggaran / Simulasi Estimasi BOSP Reguler",
  "implementationNotes": [
    "poin tindak lanjut sinkronisasi Dapodik (pendataan buku E.6)",
    "poin tindak lanjut Ruang GTK / pelatihan PTK (C.3)",
    "jadwal evaluasi triwulanan Kepala Sekolah dan tim PBD"
  ]
}

Pastikan "fourPillars" memiliki TEPAT 4 pilar mencakup: Intrakurikuler, Kokurikuler, Komunitas Belajar (Kombel), dan Supervisi Akademik.
Pastikan "irbMatrix" mencakup seluruh indikator prioritas yang ditemukan pada data sumber (A.1, A.2, A.3, D.1, D.2, D.3, D.4, D.8, D.10) plus indikator anomali penting (seperti C.3, E.2.1, E.6) jika ada di sumber.
Pastikan "estimatedTotal" berupa angka bulat Rupiah (number, bukan string).

DATA IDENTITAS & RINGKASAN:
- Sekolah: ${schoolName} | Jenjang: ${level}
- Tahun Data (N): ${reportYear} | Tahun Program (N+1): ${targetYear}
- Pagu Anggaran BOSP dari pengguna: ${budgetCeiling > 0 ? `Rp ${budgetCeiling.toLocaleString('id-ID')}` : 'Belum disertakan (gunakan Simulasi Estimasi BOSP Reguler)'}
${rawOverview ? `- Ringkasan Header Sumber: ${rawOverview.slice(0, 1500)}` : ''}

ANOMALI TERDETEKSI OTOMATIS:
${compactAnomalies}

INDIKATOR RAPOR PENDIDIKAN (SKOR MENTAH):
${compactIndicators}

REKOMENDASI PRIORITAS DARI DOKUMEN SUMBER:
${compactPriorityRecs}

REKOMENDASI KESELURUHAN DARI DOKUMEN SUMBER:
${compactAllRecs}
`;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: schemaPrompt,
      generation_config: {
        thinking_level: 'high',
      },
      store: false,
    });

    const rawText = (interaction.output_text || '').trim();
    const cleaned = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    let parsedJson: Record<string, unknown>;
    try {
      parsedJson = JSON.parse(cleaned) as Record<string, unknown>;
    } catch {
      const startIdx = cleaned.indexOf('{');
      const endIdx = cleaned.lastIndexOf('}');
      if (startIdx >= 0 && endIdx > startIdx) {
        parsedJson = JSON.parse(cleaned.slice(startIdx, endIdx + 1)) as Record<string, unknown>;
      } else {
        throw new Error('Format JSON analisis tidak dapat dibaca.');
      }
    }

    const arkasList = Array.isArray(parsedJson.arkasRows) ? parsedJson.arkasRows : [];
    const totalEstimatedBudget = arkasList.reduce(
      (sum: number, item: Record<string, unknown>) => sum + (Number(item?.estimatedTotal) || 0),
      0
    );

    res.json({
      analysis: {
        ...parsedJson,
        totalEstimatedBudget,
        generatedAt: new Date().toISOString(),
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal menyusun analisis Rapor Pendidikan.';
    console.error('Rapor Pendidikan AI Error:', message);
    res.status(500).json({
      error: message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')
        ? 'Kunci API Gemini belum valid. Periksa pengaturan Secrets.'
        : 'Gagal menyusun dokumen analisis Rapor Pendidikan. Silakan coba kembali.',
    });
  }
});

// Mount Vite in dev, static dist in production
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Lentera Akademik 97 berjalan pada port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal menjalankan server:', err);
  process.exit(1);
});
