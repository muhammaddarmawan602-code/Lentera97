import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { PdfExportSettings, SchoolStats } from '../types/academic';
import { formatTanggalID, getTodayISO, SCHOOL_LOGO_URL } from './format';
import { getPaperDimensionsMm, loadSavedPdfSettings } from './pdfGenerator';
import { generateSchoolStampDataUrl } from './stampGenerator';

export const SCHOOL_STATS_DOC_ID = 'smpn97';
export const KEMENDIKDASMEN_PROFILE_URL =
  'https://sekolah.data.kemendikdasmen.go.id/profil-sekolah/806EF595-2BF5-E011-8A44-5995521CB1D8';

/**
 * Data awal bersumber dari profil publik Kemendikdasmen SMP Negeri 97 Jakarta.
 * Nilai Tenaga Kependidikan & rincian murid per tingkat (VII/VIII/IX) disetel 0
 * agar dapat dilengkapi langsung oleh Admin/Pemilik sesuai Dapodik terbaru.
 */
export const DEFAULT_SCHOOL_STATS: SchoolStats = {
  id: SCHOOL_STATS_DOC_ID,
  schoolName: 'SMP NEGERI 97 JAKARTA',
  npsn: '20103586',
  status: 'Negeri (Pemerintah Daerah)',
  accreditation: 'A',
  curriculum: 'Kurikulum Merdeka',
  scheduleType: 'Sehari Penuh / 5 hari',
  address: 'Jl. Galur Sari Raya, Kel. Utan Kayu Selatan',
  district: 'Kec. Matraman',
  city: 'Kota Adm. Jakarta Timur',
  province: 'Prov. DKI Jakarta',
  postalCode: '13120',
  sourceUrl: KEMENDIKDASMEN_PROFILE_URL,
  lastSourceLabel: 'Data Publik Kemendikdasmen (dapat diperbarui Admin)',
  totalStudents: 970,
  maleStudents: 474,
  femaleStudents: 496,
  grade7Students: 0,
  grade8Students: 0,
  grade9Students: 0,
  teachers: 33,
  staff: 0,
  rombel: 27,
  classrooms: 27,
  labs: 4,
  libraries: 1,
  landAreaSqm: 3714,
  electricPowerVa: 3500,
  internetType: 'Dedicated',
  notes: '',
};

export function normalizeSchoolStats(raw?: Partial<SchoolStats> | null): SchoolStats {
  const s = { ...DEFAULT_SCHOOL_STATS, ...(raw || {}) };
  const male = Math.max(0, Number(s.maleStudents) || 0);
  const female = Math.max(0, Number(s.femaleStudents) || 0);
  const declaredTotal = Math.max(0, Number(s.totalStudents) || 0);
  s.maleStudents = male;
  s.femaleStudents = female;
  s.totalStudents = declaredTotal > 0 ? declaredTotal : male + female;
  s.grade7Students = Math.max(0, Number(s.grade7Students) || 0);
  s.grade8Students = Math.max(0, Number(s.grade8Students) || 0);
  s.grade9Students = Math.max(0, Number(s.grade9Students) || 0);
  s.teachers = Math.max(0, Number(s.teachers) || 0);
  s.staff = Math.max(0, Number(s.staff) || 0);
  s.rombel = Math.max(0, Number(s.rombel) || 0);
  s.classrooms = Math.max(0, Number(s.classrooms) || 0);
  s.labs = Math.max(0, Number(s.labs) || 0);
  s.libraries = Math.max(0, Number(s.libraries) || 0);
  s.landAreaSqm = Math.max(0, Number(s.landAreaSqm) || 0);
  s.electricPowerVa = Math.max(0, Number(s.electricPowerVa) || 0);
  return s;
}

async function fetchImageDataUrl(src: string): Promise<string | null> {
  if (!src) return null;
  if (src.startsWith('data:image/')) return src;
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function detectImgFmt(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) return 'JPEG';
  if (dataUrl.startsWith('data:image/webp')) return 'WEBP';
  return 'PNG';
}

function renderGenderDonutCanvas(stats: SchoolStats): string {
  const w = 640;
  const h = 380;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);

  // Subtle card border
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // Title
  ctx.fillStyle = '#0B1F3A';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Komposisi Murid (Laki-laki & Perempuan)', 28, 46);

  const male = Math.max(0, stats.maleStudents);
  const female = Math.max(0, stats.femaleStudents);
  const total = Math.max(1, male + female);
  const maleRatio = male / total;

  const cx = 185;
  const cy = 220;
  const outerR = 112;
  const innerR = 64;

  // Slice 1: Laki-laki (Navy)
  const start = -Math.PI / 2;
  const mid = start + maleRatio * Math.PI * 2;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, start, mid);
  ctx.arc(cx, cy, innerR, mid, start, true);
  ctx.closePath();
  ctx.fillStyle = '#0B1F3A';
  ctx.fill();

  // Slice 2: Perempuan (Gold)
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, mid, start + Math.PI * 2);
  ctx.arc(cx, cy, innerR, start + Math.PI * 2, mid, true);
  ctx.closePath();
  ctx.fillStyle = '#C99A2E';
  ctx.fill();

  // Center text
  ctx.fillStyle = '#0B1F3A';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(stats.totalStudents || male + female), cx, cy + 4);
  ctx.fillStyle = '#64748B';
  ctx.font = '16px Arial, sans-serif';
  ctx.fillText('Total Murid', cx, cy + 28);

  // Legend
  const lx = 340;
  ctx.textAlign = 'left';
  const malePct = Math.round((male / total) * 100);
  const femalePct = 100 - malePct;

  ctx.fillStyle = '#0B1F3A';
  ctx.fillRect(lx, 155, 22, 22);
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText('Murid Laki-laki', lx + 34, 173);
  ctx.fillStyle = '#475569';
  ctx.font = '19px Arial, sans-serif';
  ctx.fillText(`${male} murid (${malePct}%)`, lx + 34, 200);

  ctx.fillStyle = '#C99A2E';
  ctx.fillRect(lx, 238, 22, 22);
  ctx.fillStyle = '#0B1F3A';
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText('Murid Perempuan', lx + 34, 256);
  ctx.fillStyle = '#475569';
  ctx.font = '19px Arial, sans-serif';
  ctx.fillText(`${female} murid (${femalePct}%)`, lx + 34, 283);

  return canvas.toDataURL('image/png');
}

function renderBarChartCanvas(
  chartTitle: string,
  items: { label: string; value: number; color: string }[]
): string {
  const w = 640;
  const h = 380;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  ctx.fillStyle = '#0B1F3A';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(chartTitle, 28, 46);

  const chartLeft = 64;
  const chartRight = w - 34;
  const chartTop = 88;
  const chartBottom = h - 72;
  const chartW = chartRight - chartLeft;
  const chartH = chartBottom - chartTop;

  const maxVal = Math.max(1, ...items.map((i) => i.value));
  const yMax = Math.ceil(maxVal * 1.18);

  // Horizontal grid lines
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.fillStyle = '#64748B';
  ctx.font = '14px Arial, sans-serif';
  ctx.textAlign = 'right';
  for (let i = 0; i <= 4; i++) {
    const val = Math.round((yMax / 4) * i);
    const y = chartBottom - (chartH * i) / 4;
    ctx.beginPath();
    ctx.moveTo(chartLeft, y);
    ctx.lineTo(chartRight, y);
    ctx.stroke();
    ctx.fillText(String(val), chartLeft - 10, y + 5);
  }

  const slotW = chartW / Math.max(1, items.length);
  const barW = Math.min(76, slotW * 0.56);

  items.forEach((item, idx) => {
    const xCenter = chartLeft + slotW * idx + slotW / 2;
    const x = xCenter - barW / 2;
    const barH = Math.max(4, (item.value / yMax) * chartH);
    const y = chartBottom - barH;

    ctx.fillStyle = item.color;
    ctx.fillRect(x, y, barW, barH);

    // Value label
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(item.value), xCenter, y - 8);

    // X-axis label
    ctx.fillStyle = '#334155';
    ctx.font = '15px Arial, sans-serif';
    ctx.fillText(item.label, xCenter, chartBottom + 28);
  });

  return canvas.toDataURL('image/png');
}

export async function exportSchoolStatsPdf(
  rawStats: SchoolStats,
  overrideSettings?: PdfExportSettings
): Promise<void> {
  const stats = normalizeSchoolStats(rawStats);
  const settings = overrideSettings || loadSavedPdfSettings();
  const { widthMm, heightMm } = getPaperDimensionsMm(settings);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [Math.min(widthMm, heightMm), Math.max(widthMm, heightMm)],
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const ml = 16;
  const mr = 16;
  const mt = 14;
  const mb = 16;
  const contentWidth = pageWidth - ml - mr;

  // Kop Surat: Logo kiri, seluruh teks rata tengah
  const logoSrc = settings.customLogoDataUrl?.trim() || SCHOOL_LOGO_URL;
  const logoData = settings.showLogo ? await fetchImageDataUrl(logoSrc) : null;
  const logoSize = logoData ? 19 : 0;
  const textCenterX = pageWidth / 2;
  let y = mt + 3.5;

  if (settings.headerAgencyLine) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text(settings.headerAgencyLine, textCenterX, y, { align: 'center' });
    y += 3.8;
  }
  if (settings.headerSubAgencyLine) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(30, 41, 59);
    doc.text(settings.headerSubAgencyLine, textCenterX, y, { align: 'center' });
    y += 4.3;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(11, 31, 58);
  doc.text(stats.schoolName || settings.schoolName || 'SMP NEGERI 97 JAKARTA', textCenterX, y + 0.5, {
    align: 'center',
  });
  y += 5;

  const addressLine = [stats.address, stats.district, stats.city, stats.postalCode]
    .filter(Boolean)
    .join(', ');
  if (addressLine) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(71, 85, 105);
    doc.text(addressLine, textCenterX, y, { align: 'center' });
    y += 3.4;
  }
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.4);
  doc.setTextColor(100, 116, 139);
  doc.text(`NPSN: ${stats.npsn} · Akreditasi ${stats.accreditation} · ${stats.curriculum}`, textCenterX, y, {
    align: 'center',
  });
  y += 3.5;

  const headerBottom = Math.max(y, mt + (logoData ? logoSize + 1.5 : 16));
  if (logoData) {
    doc.addImage(
      logoData,
      detectImgFmt(logoData),
      ml,
      mt + Math.max(0, (headerBottom - mt - logoSize - 1.5) / 2),
      logoSize,
      logoSize
    );
  }
  const ruleY = headerBottom + 1.5;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.85);
  doc.line(ml, ruleY, pageWidth - mr, ruleY);
  doc.setLineWidth(0.25);
  doc.line(ml, ruleY + 1.3, pageWidth - mr, ruleY + 1.3);

  let cursorY = ruleY + 8;

  // Judul Dokumen
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(11, 31, 58);
  doc.text('PROFIL & DATA STATISTIK SEKOLAH', textCenterX, cursorY, { align: 'center' });
  cursorY += 4.8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Tahun Pelajaran ${settings.academicYearLabel} · Dicetak ${formatTanggalID(new Date())}`,
    textCenterX,
    cursorY,
    { align: 'center' }
  );
  cursorY += 7;

  // KPI Summary Strip (4 boxes)
  const ratioTeacher = stats.teachers > 0 ? (stats.totalStudents / stats.teachers).toFixed(1) : '-';
  const ratioRombel = stats.rombel > 0 ? (stats.totalStudents / stats.rombel).toFixed(1) : '-';
  const kpis = [
    { label: 'TOTAL MURID', val: String(stats.totalStudents), sub: `${stats.maleStudents} L · ${stats.femaleStudents} P` },
    { label: 'GURU & TENDIK', val: `${stats.teachers}`, sub: stats.staff > 0 ? `+ ${stats.staff} tendik` : 'Tendik belum diisi' },
    { label: 'ROMBEL / KELAS', val: `${stats.rombel} / ${stats.classrooms}`, sub: `Rasio ${ratioRombel} murid/rombel` },
    { label: 'RASIO MURID:GURU', val: `${ratioTeacher}:1`, sub: `Akreditasi ${stats.accreditation}` },
  ];
  const gap = 3;
  const boxW = (contentWidth - gap * 3) / 4;
  kpis.forEach((k, idx) => {
    const bx = ml + idx * (boxW + gap);
    doc.setFillColor(246, 248, 251);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.roundedRect(bx, cursorY, boxW, 18, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(k.label, bx + 3, cursorY + 4.8);

    doc.setFontSize(12);
    doc.setTextColor(11, 31, 58);
    doc.text(k.val, bx + 3, cursorY + 11.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(71, 85, 105);
    doc.text(k.sub, bx + 3, cursorY + 15.6);
  });
  cursorY += 24;

  // Embedded Visual Charts (side-by-side)
  const chartW = (contentWidth - 4) / 2;
  const chartH = chartW * (380 / 640);
  const donutUrl = renderGenderDonutCanvas(stats);
  const infraChartUrl = renderBarChartCanvas('Sarana & Prasarana Utama', [
    { label: 'R. Kelas', value: stats.classrooms, color: '#0B1F3A' },
    { label: 'Rombel', value: stats.rombel, color: '#1E40AF' },
    { label: 'Lab', value: stats.labs, color: '#C99A2E' },
    { label: 'Perpus', value: stats.libraries, color: '#0F766E' },
  ]);
  if (donutUrl) doc.addImage(donutUrl, 'PNG', ml, cursorY, chartW, chartH);
  if (infraChartUrl) doc.addImage(infraChartUrl, 'PNG', ml + chartW + 4, cursorY, chartW, chartH);
  cursorY += chartH + 6;

  // Optional Grade Distribution Chart if filled in
  const hasGrades = (stats.grade7Students || 0) + (stats.grade8Students || 0) + (stats.grade9Students || 0) > 0;
  if (hasGrades) {
    const gradeChartUrl = renderBarChartCanvas('Distribusi Murid per Tingkat Kelas', [
      { label: 'Kelas VII', value: stats.grade7Students || 0, color: '#0B1F3A' },
      { label: 'Kelas VIII', value: stats.grade8Students || 0, color: '#1E40AF' },
      { label: 'Kelas IX', value: stats.grade9Students || 0, color: '#C99A2E' },
    ]);
    if (gradeChartUrl) {
      doc.addImage(gradeChartUrl, 'PNG', ml, cursorY, contentWidth * 0.58, contentWidth * 0.58 * (380 / 640));
      cursorY += contentWidth * 0.58 * (380 / 640) + 6;
    }
  }

  // Tabel Identitas & Sarpras
  autoTable(doc, {
    startY: cursorY,
    head: [['Identitas Satuan Pendidikan', 'Keterangan', 'Data Sumber Daya & Sarpras', 'Nilai']],
    body: [
      ['Nama Sekolah', stats.schoolName, 'Jumlah Murid (L / P)', `${stats.totalStudents} (${stats.maleStudents} L / ${stats.femaleStudents} P)`],
      ['NPSN', stats.npsn, 'Pendidik (Guru)', `${stats.teachers} orang`],
      ['Status / Akreditasi', `${stats.status} · ${stats.accreditation}`, 'Tenaga Kependidikan', stats.staff > 0 ? `${stats.staff} orang` : 'Belum diisi'],
      ['Kurikulum', stats.curriculum, 'Rombongan Belajar', `${stats.rombel} rombel`],
      ['Waktu Belajar', stats.scheduleType || '-', 'Ruang Kelas', `${stats.classrooms} ruang`],
      ['Luas Tanah', stats.landAreaSqm ? `${stats.landAreaSqm.toLocaleString('id-ID')} m²` : '-', 'Laboratorium / Perpus', `${stats.labs} lab / ${stats.libraries} perpustakaan`],
      ['Daya Listrik', stats.electricPowerVa ? `${stats.electricPowerVa.toLocaleString('id-ID')} VA` : '-', 'Akses Internet', stats.internetType || '-'],
    ],
    margin: { left: ml, right: mr, bottom: mb + 6 },
    styles: { font: 'helvetica', fontSize: 7.8, cellPadding: 2.3, textColor: [30, 41, 59], lineColor: [203, 213, 225], lineWidth: 0.2 },
    headStyles: { fillColor: [11, 31, 58], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [246, 248, 251] },
  });

  const lastTable = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
  cursorY = (lastTable?.finalY ?? cursorY) + 7;

  if (stats.notes?.trim()) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    const nLines = doc.splitTextToSize(`Catatan: ${stats.notes.trim()}`, contentWidth);
    doc.text(nLines, ml, cursorY);
    cursorY += nLines.length * 3.8 + 4;
  }

  // Pastikan ruang cukup untuk tanda tangan & stempel
  if (cursorY + 46 > pageHeight - mb) {
    doc.addPage();
    cursorY = mt + 10;
  }

  // Blok Tanda Tangan + Stempel Menimpa Sisi Kiri TTD Kepala Sekolah
  if (settings.showSignatureBlock !== false) {
    const sigLayout = settings.signatureLayout || 'keduanya';
    const showPrincipal = sigLayout === 'keduanya' || sigLayout === 'kepsek_saja';
    const showWakasek = sigLayout === 'keduanya' || sigLayout === 'wakasek_saja';
    const loc = (settings.signatureLocation || 'Jakarta').trim();
    const dateLabel = formatTanggalID(settings.signatureDate || getTodayISO());
    const colW = contentWidth / 2;
    const leftX = ml;
    const rightX = ml + colW + 8;
    const blockStartY = cursorY + 2;

    if (settings.showStamp !== false && showPrincipal) {
      const stampSize = Math.max(26, Math.min(46, settings.stampSizeMm || 38));
      const stampUrl =
        settings.stampMode === 'unggah' && settings.stampCustomDataUrl?.trim()
          ? settings.stampCustomDataUrl.trim()
          : generateSchoolStampDataUrl(settings);
      if (stampUrl) {
        try {
          doc.addImage(
            stampUrl,
            detectImgFmt(stampUrl),
            Math.max(ml - 2, rightX - stampSize * 0.44),
            blockStartY + 1,
            stampSize,
            stampSize
          );
        } catch {
          // ignore
        }
      }
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(30, 41, 59);
    doc.text(`${loc}, ${dateLabel}`, rightX, blockStartY);
    const titleY = blockStartY + 4.8;

    if (sigLayout === 'keduanya' && showWakasek) {
      doc.setFont('helvetica', 'normal');
      doc.text('Mengetahui / Penyusun,', leftX, titleY);
      doc.setFont('helvetica', 'bold');
      doc.text(settings.authorTitle || 'Wakil Kepala Sekolah Bidang Kurikulum,', leftX, titleY + 4.5);
      if (settings.authorSignatureDataUrl?.trim()) {
        try {
          doc.addImage(settings.authorSignatureDataUrl.trim(), detectImgFmt(settings.authorSignatureDataUrl.trim()), leftX + 2, titleY + 6.5, 42, 16);
        } catch {
          // ignore
        }
      }
      const wName = (settings.authorName || '').trim() || '( .................................... )';
      doc.text(wName, leftX, titleY + 25.5);
      if (settings.authorName?.trim()) {
        doc.setLineWidth(0.3);
        doc.line(leftX, titleY + 26.5, leftX + doc.getTextWidth(wName), titleY + 26.5);
      }
      if (settings.authorNip?.trim()) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.text(settings.authorNip.trim(), leftX, titleY + 30.2);
        doc.setFontSize(9.2);
      }
    }

    if (showPrincipal) {
      doc.setFont('helvetica', 'normal');
      doc.text(sigLayout === 'keduanya' ? 'Mengetahui,' : ' ', rightX, titleY);
      doc.setFont('helvetica', 'bold');
      doc.text(settings.principalTitle || 'Kepala SMP Negeri 97 Jakarta,', rightX, titleY + 4.5);
      if (settings.principalSignatureDataUrl?.trim()) {
        try {
          doc.addImage(settings.principalSignatureDataUrl.trim(), detectImgFmt(settings.principalSignatureDataUrl.trim()), rightX + 2, titleY + 6.5, 44, 17);
        } catch {
          // ignore
        }
      }
      const pName = (settings.principalName || 'AGUS SULAMTO, M.Pd').trim();
      doc.text(pName, rightX, titleY + 25.5);
      doc.setLineWidth(0.35);
      doc.line(rightX, titleY + 26.5, rightX + doc.getTextWidth(pName), titleY + 26.5);
      if (settings.principalNip?.trim()) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.text(settings.principalNip.trim(), rightX, titleY + 30.2);
      }
    } else if (sigLayout === 'wakasek_saja' && showWakasek) {
      doc.setFont('helvetica', 'normal');
      doc.text('Yang membuat,', rightX, titleY);
      doc.setFont('helvetica', 'bold');
      doc.text(settings.authorTitle || 'Wakil Kepala Sekolah Bidang Kurikulum,', rightX, titleY + 4.5);
      const wName = (settings.authorName || '').trim() || '( .................................... )';
      doc.text(wName, rightX, titleY + 25.5);
      if (settings.authorNip?.trim()) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.text(settings.authorNip.trim(), rightX, titleY + 30.2);
      }
    }
  }

  // Footer
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.line(ml, pageHeight - 11, pageWidth - mr, pageHeight - 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text(`Sumber acuan: Kemendikdasmen (NPSN ${stats.npsn}) · Lentera Akademik 97`, ml, pageHeight - 6.8);
  doc.text(`Halaman 1 dari ${doc.getNumberOfPages()}`, pageWidth - mr, pageHeight - 6.8, { align: 'right' });

  doc.save(`statistik-smpn-97-jakarta-${stats.npsn}.pdf`);
}
