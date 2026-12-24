import * as XLSX from 'xlsx';
import { RaporRawIndicator, RaporRecommendationRow } from '../types/academic';

export interface ParsedRaporWorkbook {
  schoolName: string;
  level: string;
  reportYear: number;
  targetYear: number;
  updatedDate: string;
  sourceFileName: string;
  sourceUrl?: string;
  sourceType: 'excel' | 'gdrive';
  sheetNames: string[];
  rawOverview: string;
  indicators: RaporRawIndicator[];
  priorityRecommendations: RaporRecommendationRow[];
  allRecommendations: RaporRecommendationRow[];
  anomalies: string[];
}

function cleanStr(v: unknown): string {
  if (v === null || v === undefined) return '';
  return String(v).replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
}

function parseIndoNumber(raw: string): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/%/g, '').replace(/\s/g, '').replace(',', '.');
  if (!cleaned || cleaned === '-' || cleaned === '—' || /tidak|belum/i.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function detectStatusLabel(rawLabel: string, fallbackText = ''): string {
  const combined = `${rawLabel} ${fallbackText}`.toLowerCase();
  if (/data belum tersedia|capaian tidak tersedia|tidak tersedia|belum tersedia/.test(combined)) {
    return 'Data Belum Tersedia';
  }
  if (/\bbaik\b|di atas kompetensi|sudah baik|membudaya|aman\b|berkebinekaan/.test(combined)) {
    return 'Baik';
  }
  if (/\bsedang\b|mencapai kompetensi|cukup\b|mulai berkembang|berkembang/.test(combined)) {
    return 'Sedang';
  }
  if (/\bkurang\b|di bawah kompetensi|perlu intervensi|rendah|rawan/.test(combined)) {
    return 'Kurang';
  }
  return rawLabel || 'Tidak Tersedia';
}

function findHeaderRow(rows: unknown[][], keywords: RegExp[]): number {
  let bestRow = -1;
  let bestScore = 0;
  const maxScan = Math.min(rows.length, 30);
  for (let i = 0; i < maxScan; i++) {
    const row = rows[i] || [];
    const text = row.map(cleanStr).join(' ').toLowerCase();
    if (!text) continue;
    let score = 0;
    for (const rx of keywords) {
      if (rx.test(text)) score += 1;
    }
    if (score > bestScore && score >= 2) {
      bestScore = score;
      bestRow = i;
    }
  }
  return bestRow;
}

function extractRecommendations(rows: unknown[][]): RaporRecommendationRow[] {
  const headerIdx = findHeaderRow(rows, [
    /identifikasi/i,
    /akar masalah/i,
    /kegiatan benahi|benahi/i,
    /arkas|inspirasi/i,
  ]);
  if (headerIdx < 0) return [];
  const headers = (rows[headerIdx] || []).map((c) => cleanStr(c).toLowerCase());

  const idxIdent = headers.findIndex((h) => /identifikasi|indikator prioritas/.test(h));
  const idxRoot = headers.findIndex((h) => /akar masalah/.test(h));
  const idxBenahi = headers.findIndex((h) => /kegiatan benahi/.test(h));
  const idxInsp = headers.findIndex((h) => /inspirasi/.test(h));
  const idxArkas = headers.findIndex((h) => /arkas|kegiatan arkas/.test(h));

  const out: RaporRecommendationRow[] = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const identification = idxIdent >= 0 ? cleanStr(r[idxIdent]) : '';
    const rootCause = idxRoot >= 0 ? cleanStr(r[idxRoot]) : '';
    const benahiActivity = idxBenahi >= 0 ? cleanStr(r[idxBenahi]) : '';
    const inspiration = idxInsp >= 0 ? cleanStr(r[idxInsp]) : '';
    const arkasActivity = idxArkas >= 0 ? cleanStr(r[idxArkas]) : '';
    if (!identification && !rootCause && !benahiActivity && !arkasActivity) continue;
    out.push({
      identification,
      rootCause,
      benahiActivity,
      inspiration,
      arkasActivity,
    });
    if (out.length >= 120) break;
  }
  return out;
}

function extractIndicatorsFromSheet(rows: unknown[][]): {
  indicators: RaporRawIndicator[];
  yearHint: number | null;
  schoolHint: string;
  updatedHint: string;
  overview: string;
} {
  let yearHint: number | null = null;
  let schoolHint = '';
  let updatedHint = '';
  const overviewLines: string[] = [];

  // Scan top 20 rows for metadata (school name, year, updated date)
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const line = (rows[i] || []).map(cleanStr).filter(Boolean).join(' ');
    if (!line) continue;
    if (i < 10 && overviewLines.length < 8) overviewLines.push(line.slice(0, 220));

    if (!schoolHint) {
      const mSchool = line.match(/(?:nama satuan pendidikan|satuan pendidikan|nama sekolah)\s*[:\-]?\s*([A-Z0-9 .,'-]{5,80})/i);
      if (mSchool) schoolHint = cleanStr(mSchool[1]);
      else if (/\b(SMP|SMA|SMK|SD|MTS|MA|MI)\s+(NEGERI|SWASTA|N)?\s*[0-9A-Z]/i.test(line) && line.length < 90) {
        schoolHint = line;
      }
    }

    if (!yearHint) {
      const mYear = line.match(/rapor\s+pendidikan[^\d]{0,20}(20[2-3]\d)/i) || line.match(/skor\s+rapor\s+(20[2-3]\d)/i);
      if (mYear) yearHint = Number(mYear[1]);
    }

    if (!updatedHint) {
      const mDate = line.match(/(?:diperbarui|pembaruan|tanggal unduh|update)\s*[:\-]?\s*([0-9]{1,2}\s+[a-zA-Z]+\s+20\d{2}|[0-9]{2}[\/-][0-9]{2}[\/-]20\d{2})/i);
      if (mDate) updatedHint = cleanStr(mDate[1]);
    }
  }

  const headerIdx = findHeaderRow(rows, [
    /indikator|nomor indikator|no\.?\b/i,
    /skor|capaian|nilai|label/i,
    /perubahan|delta|tahun lalu|sebelum/i,
  ]);

  let colCode = -1;
  let colName = -1;
  let colLabel = -1;
  let colScoreN = -1;
  let colScorePrev = -1;
  let colDelta = -1;
  let colDef = -1;

  if (headerIdx >= 0) {
    const hRows = (rows[headerIdx] || []).map((c) => cleanStr(c));
    hRows.forEach((h, idx) => {
      const low = h.toLowerCase();
      if (colCode < 0 && /^(no|nomor|kode|kode indikator)$/.test(low)) colCode = idx;
      if (colName < 0 && /indikator/.test(low) && !/nomor|kode/.test(low)) colName = idx;
      if (colLabel < 0 && /label capaian|capaian$|predikat|status/.test(low)) colLabel = idx;
      if (colDef < 0 && /definisi/.test(low)) colDef = idx;
      if (colDelta < 0 && /perubahan|delta|selisih|naik.*turun/.test(low)) colDelta = idx;

      const yearMatch = h.match(/(20[2-3]\d)/);
      if (/skor|nilai/.test(low) && !/perubahan|delta/.test(low)) {
        if (yearMatch) {
          const yr = Number(yearMatch[1]);
          if (!yearHint || yr > yearHint) {
            if (colScoreN >= 0 && colScorePrev < 0) colScorePrev = colScoreN;
            yearHint = yr;
            colScoreN = idx;
          } else if (colScorePrev < 0) {
            colScorePrev = idx;
          }
        } else if (/tahun lalu|sebelum|lalu/.test(low)) {
          colScorePrev = idx;
        } else if (colScoreN < 0) {
          colScoreN = idx;
        } else if (colScorePrev < 0) {
          colScorePrev = idx;
        }
      }
    });
  }

  const codeRegex = /^([A-E]\.\d{1,2}(?:\.\d{1,2})?)\b/i;
  const indicators: RaporRawIndicator[] = [];
  const seenCodes = new Set<string>();

  const startScan = headerIdx >= 0 ? headerIdx + 1 : 0;
  for (let i = startScan; i < rows.length; i++) {
    const r = rows[i] || [];
    if (!r.length) continue;

    // Detect code from colCode or first 3 cells
    let code = '';
    let detectedCodeCol = -1;
    if (colCode >= 0) {
      const m = cleanStr(r[colCode]).match(codeRegex);
      if (m) {
        code = m[1].toUpperCase();
        detectedCodeCol = colCode;
      }
    }
    if (!code) {
      for (let c = 0; c < Math.min(4, r.length); c++) {
        const m = cleanStr(r[c]).match(codeRegex);
        if (m) {
          code = m[1].toUpperCase();
          detectedCodeCol = c;
          break;
        }
      }
    }
    if (!code || seenCodes.has(code)) continue;
    seenCodes.add(code);

    const rawNameCell = colName >= 0 ? cleanStr(r[colName]) : cleanStr(r[detectedCodeCol + 1]);
    const indicatorName = rawNameCell.replace(codeRegex, '').replace(/^[\s\-–:.]+/, '').trim() || rawNameCell || code;
    const rawLabel = colLabel >= 0 ? cleanStr(r[colLabel]) : '';
    const rawScoreN = colScoreN >= 0 ? cleanStr(r[colScoreN]) : '';
    const rawScorePrev = colScorePrev >= 0 ? cleanStr(r[colScorePrev]) : '';
    let rawDelta = colDelta >= 0 ? cleanStr(r[colDelta]) : '';
    const rawDef = colDef >= 0 ? cleanStr(r[colDef]) : '';

    const numN = parseIndoNumber(rawScoreN);
    const numPrev = parseIndoNumber(rawScorePrev);
    let deltaNumeric = parseIndoNumber(rawDelta);

    if (deltaNumeric === null && numN !== null && numPrev !== null) {
      deltaNumeric = Number((numN - numPrev).toFixed(2));
      const sign = deltaNumeric > 0 ? '+' : '';
      rawDelta = `${sign}${deltaNumeric.toFixed(2).replace('.', ',')}`;
    }

    const statusLabel = detectStatusLabel(rawLabel, `${rawScoreN} ${rawDef}`);
    const level: 1 | 2 = code.split('.').length >= 3 ? 2 : 1;

    indicators.push({
      code,
      indicator: indicatorName,
      level,
      scoreN: rawScoreN || (statusLabel === 'Data Belum Tersedia' ? 'Data Belum Tersedia' : '-'),
      scorePrev: rawScorePrev || '-',
      delta: rawDelta || '-',
      deltaNumeric,
      statusLabel,
      definition: rawDef ? rawDef.slice(0, 260) : undefined,
    });

    if (indicators.length >= 260) break;
  }

  return {
    indicators,
    yearHint,
    schoolHint,
    updatedHint,
    overview: overviewLines.join(' | '),
  };
}

function detectAnomalies(indicators: RaporRawIndicator[]): string[] {
  const anomalies: string[] = [];
  for (const ind of indicators) {
    if (ind.statusLabel === 'Data Belum Tersedia') {
      anomalies.push(`${ind.code} (${ind.indicator}): Data/Capaian Belum Tersedia (periksa sinkronisasi Dapodik/Ruang GTK).`);
    }
    if (ind.code === 'E.2.1' || /belanja.*peningkatan mutu gtk/i.test(ind.indicator)) {
      const n = parseIndoNumber(ind.scoreN);
      if (n !== null && n <= 1) {
        anomalies.push(`${ind.code} (${ind.indicator}): Alokasi sangat rendah/0% (${ind.scoreN}).`);
      }
    }
    if (ind.level === 2 && ind.statusLabel === 'Kurang') {
      anomalies.push(`${ind.code} (${ind.indicator}): Subindikator Level 2 berstatus KURANG (skor ${ind.scoreN}).`);
    }
    if (ind.deltaNumeric !== null && ind.deltaNumeric <= -2) {
      anomalies.push(`${ind.code} (${ind.indicator}): Mengalami penurunan tajam (${ind.delta}) dibanding tahun lalu.`);
    }
  }
  return anomalies.slice(0, 30);
}

export function parseRaporWorkbookFromBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  sourceType: 'excel' | 'gdrive',
  sourceUrl?: string
): ParsedRaporWorkbook {
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetNames = wb.SheetNames;

  let bestIndicators: RaporRawIndicator[] = [];
  let yearHint: number | null = null;
  let schoolHint = '';
  let updatedHint = '';
  let rawOverview = '';
  let priorityRecommendations: RaporRecommendationRow[] = [];
  let allRecommendations: RaporRecommendationRow[] = [];

  for (const name of sheetNames) {
    const ws = wb.Sheets[name];
    if (!ws) continue;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
    if (!rows.length) continue;

    const lowerName = name.toLowerCase();
    if (/rekomendasi.*prioritas/.test(lowerName)) {
      const recs = extractRecommendations(rows);
      if (recs.length) priorityRecommendations = recs;
      continue;
    }
    if (/rekomendasi.*keseluruhan|semua.*rekomendasi|rekomendasi/.test(lowerName)) {
      const recs = extractRecommendations(rows);
      if (recs.length) {
        if (/prioritas/.test(lowerName) && !priorityRecommendations.length) {
          priorityRecommendations = recs;
        } else {
          allRecommendations = allRecommendations.concat(recs).slice(0, 140);
        }
      }
      continue;
    }

    const extracted = extractIndicatorsFromSheet(rows);
    if (extracted.indicators.length > bestIndicators.length) {
      bestIndicators = extracted.indicators;
      rawOverview = extracted.overview || rawOverview;
    }
    if (!yearHint && extracted.yearHint) yearHint = extracted.yearHint;
    if (!schoolHint && extracted.schoolHint) schoolHint = extracted.schoolHint;
    if (!updatedHint && extracted.updatedHint) updatedHint = extracted.updatedHint;
  }

  // Fallback: detect year from filename
  if (!yearHint) {
    const fnYear = fileName.match(/(20[2-3]\d)/);
    if (fnYear) yearHint = Number(fnYear[1]);
  }
  const reportYear = yearHint || new Date().getFullYear() - 1;
  const targetYear = reportYear + 1;

  // Fallback school name from filename or default SMPN 97 Jakarta
  let schoolName = schoolHint;
  if (!schoolName) {
    const fnSchool = fileName.match(/(SMP|SMA|SMK|SD)[^._\-]{2,40}/i);
    schoolName = fnSchool ? fnSchool[0].replace(/[_]+/g, ' ').trim().toUpperCase() : 'SMP NEGERI 97 JAKARTA';
  }

  const level = /SMP|MTS/i.test(schoolName)
    ? 'SMP'
    : /SMA|MA\b/i.test(schoolName)
    ? 'SMA'
    : /SMK/i.test(schoolName)
    ? 'SMK'
    : /SD|MI\b/i.test(schoolName)
    ? 'SD'
    : 'SMP';

  const anomalies = detectAnomalies(bestIndicators);

  return {
    schoolName,
    level,
    reportYear,
    targetYear,
    updatedDate: updatedHint || '-',
    sourceFileName: fileName,
    sourceUrl,
    sourceType,
    sheetNames,
    rawOverview,
    indicators: bestIndicators,
    priorityRecommendations,
    allRecommendations,
    anomalies,
  };
}

export async function parseRaporExcelFile(file: File): Promise<ParsedRaporWorkbook> {
  const buf = await file.arrayBuffer();
  return parseRaporWorkbookFromBuffer(buf, file.name, 'excel');
}

export function decodeBase64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}
