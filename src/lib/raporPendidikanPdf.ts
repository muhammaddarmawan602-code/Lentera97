import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  PdfExportSettings,
  RaporAnalysisDocument,
  RaporRawIndicator,
} from '../types/academic';
import { formatTanggalID, getTodayISO, SCHOOL_LOGO_URL } from './format';
import { loadSavedPdfSettings } from './pdfGenerator';
import { generateSchoolStampDataUrl } from './stampGenerator';

export interface ExportRaporPdfOptions {
  analysis: RaporAnalysisDocument;
  rawIndicators: RaporRawIndicator[];
  sourceFileName: string;
  sourceUrl?: string;
  committeeChairName?: string;
  orientation?: 'landscape' | 'portrait';
  pdfSettings?: PdfExportSettings;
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

function formatStatusBadge(status: string): string {
  const s = (status || '').toLowerCase();
  if (s.includes('baik')) return '[BAIK]';
  if (s.includes('sedang')) return '[SEDANG]';
  if (s.includes('kurang')) return '[KURANG]';
  return '[DATA BELUM TERSEDIA]';
}

function formatTrendBadge(trendLabel: string, delta: string): string {
  const t = (trendLabel || '').toLowerCase();
  if (t.includes('naik') || (delta && delta.startsWith('+'))) return `[▲ Naik ${delta && delta !== '-' ? delta : ''}]`.trim();
  if (t.includes('turun') || (delta && delta.startsWith('-'))) return `[▼ Turun ${delta && delta !== '-' ? delta : ''}]`.trim();
  if (t.includes('tetap')) return `[= Tetap ${delta && delta !== '-' ? delta : ''}]`.trim();
  return delta && delta !== '-' ? delta : '-';
}

function formatRupiah(amount: number): string {
  const val = Math.max(0, Math.round(Number(amount) || 0));
  return `Rp ${val.toLocaleString('id-ID')}`;
}

function renderPriorityComparisonChart(analysis: RaporAnalysisDocument): string | null {
  const rows = analysis.irbMatrix
    .map((r) => {
      const n = Number(String(r.scoreN || '').replace(/%/g, '').replace(',', '.'));
      const p = Number(String(r.scorePrev || '').replace(/%/g, '').replace(',', '.'));
      if (!Number.isFinite(n)) return null;
      return {
        code: r.code,
        scoreN: n,
        scorePrev: Number.isFinite(p) ? p : null,
      };
    })
    .filter((x): x is { code: string; scoreN: number; scorePrev: number | null } => x !== null)
    .slice(0, 10);

  if (rows.length === 0) return null;

  const w = 1040;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  ctx.fillStyle = '#0B1F3A';
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(
    `Perbandingan Skor Indikator Prioritas: Tahun ${analysis.metadata.reportYear - 1} vs Tahun ${analysis.metadata.reportYear}`,
    24,
    34
  );

  // Legend
  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(w - 280, 19, 16, 16);
  ctx.fillStyle = '#334155';
  ctx.font = '14px Arial, sans-serif';
  ctx.fillText(`Tahun ${analysis.metadata.reportYear - 1}`, w - 258, 32);

  ctx.fillStyle = '#0B1F3A';
  ctx.fillRect(w - 150, 19, 16, 16);
  ctx.fillStyle = '#334155';
  ctx.fillText(`Tahun ${analysis.metadata.reportYear}`, w - 128, 32);

  const left = 56;
  const right = w - 24;
  const top = 64;
  const bottom = h - 48;
  const cw = right - left;
  const ch = bottom - top;

  const maxScore = Math.max(100, ...rows.flatMap((r) => [r.scoreN, r.scorePrev ?? 0]));
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.fillStyle = '#64748B';
  ctx.font = '12px Arial, sans-serif';
  ctx.textAlign = 'right';
  for (let i = 0; i <= 4; i++) {
    const val = Math.round((maxScore / 4) * i);
    const y = bottom - (ch * i) / 4;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
    ctx.fillText(String(val), left - 8, y + 4);
  }

  const slot = cw / rows.length;
  const barW = Math.min(28, slot * 0.34);

  rows.forEach((r, idx) => {
    const center = left + slot * idx + slot / 2;
    if (r.scorePrev !== null) {
      const hPrev = Math.max(3, (r.scorePrev / maxScore) * ch);
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(center - barW - 2, bottom - hPrev, barW, hPrev);
    }
    const hN = Math.max(3, (r.scoreN / maxScore) * ch);
    ctx.fillStyle = '#0B1F3A';
    ctx.fillRect(r.scorePrev !== null ? center + 2 : center - barW / 2, bottom - hN, barW, hN);

    ctx.fillStyle = '#0B1F3A';
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(r.scoreN), r.scorePrev !== null ? center + 2 + barW / 2 : center, bottom - hN - 5);

    ctx.fillStyle = '#334155';
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.fillText(r.code, center, bottom + 22);
  });

  return canvas.toDataURL('image/png');
}

function drawSectionHeading(doc: jsPDF, num: number, label: string, x: number, y: number, width: number): number {
  doc.setFillColor(11, 31, 58);
  doc.rect(x, y, 3, 6.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(11, 31, 58);
  doc.text(`BAGIAN ${num}: ${label}`, x + 5.5, y + 4.8);
  doc.setDrawColor(201, 154, 46);
  doc.setLineWidth(0.35);
  doc.line(x, y + 7.5, x + width, y + 7.5);
  return y + 11;
}

export async function exportRaporPendidikanPdf(options: ExportRaporPdfOptions): Promise<void> {
  const {
    analysis,
    rawIndicators,
    sourceFileName,
    sourceUrl,
    committeeChairName = '',
    orientation = 'landscape',
    pdfSettings,
  } = options;

  const settings = pdfSettings || loadSavedPdfSettings();
  const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const ml = 12;
  const mr = 12;
  const mt = 12;
  const mb = 14;
  const contentWidth = pageWidth - ml - mr;

  const logoSrc = settings.customLogoDataUrl?.trim() || SCHOOL_LOGO_URL;
  const logoData = settings.showLogo ? await fetchImageDataUrl(logoSrc) : null;

  let cursorY = mt;

  // ── Kop Surat Resmi: Logo kiri, seluruh teks rata tengah ───────────────────
  const centerX = pageWidth / 2;
  const logoSize = logoData ? 18 : 0;
  let y = mt + 3;

  if (settings.headerAgencyLine) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(30, 41, 59);
    doc.text(settings.headerAgencyLine, centerX, y, { align: 'center' });
    y += 3.6;
  }
  if (settings.headerSubAgencyLine) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.text(settings.headerSubAgencyLine, centerX, y, { align: 'center' });
    y += 4.1;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(11, 31, 58);
  doc.text(
    (analysis.metadata.schoolName || settings.schoolName || 'SMP NEGERI 97 JAKARTA').toUpperCase(),
    centerX,
    y + 0.4,
    { align: 'center' }
  );
  y += 4.7;
  if (settings.schoolAddress) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(71, 85, 105);
    doc.text(settings.schoolAddress, centerX, y, { align: 'center' });
    y += 3.2;
  }
  if (settings.schoolContact) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(settings.schoolContact, centerX, y, { align: 'center' });
    y += 3.2;
  }

  const headBottom = Math.max(y, mt + (logoData ? logoSize + 1 : 15));
  if (logoData) {
    doc.addImage(
      logoData,
      detectImgFmt(logoData),
      ml,
      mt + Math.max(0, (headBottom - mt - logoSize - 1) / 2),
      logoSize,
      logoSize
    );
  }
  const ruleY = headBottom + 1.2;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.8);
  doc.line(ml, ruleY, pageWidth - mr, ruleY);
  doc.setLineWidth(0.25);
  doc.line(ml, ruleY + 1.2, pageWidth - mr, ruleY + 1.2);
  cursorY = ruleY + 6.5;

  const ensureSpace = (needed: number) => {
    if (cursorY + needed > pageHeight - mb) {
      doc.addPage();
      cursorY = mt + 2;
    }
  };

  // ── BAGIAN 1: HEADER & IDENTITAS SATUAN PENDIDIKAN ─────────────────────────
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(11, 31, 58);
  doc.text(
    `LAPORAN ANALISIS RAPOR PENDIDIKAN TAHUN ${analysis.metadata.reportYear} & RANCANGAN PROGRAM AKADEMIK TAHUN ${analysis.metadata.targetYear}`,
    centerX,
    cursorY,
    { align: 'center', maxWidth: contentWidth }
  );
  cursorY += 8.5;

  cursorY = drawSectionHeading(doc, 1, 'IDENTITAS SATUAN PENDIDIKAN & DOKUMEN SUMBER', ml, cursorY, contentWidth);

  autoTable(doc, {
    startY: cursorY,
    head: [['Atribut Metadata', 'Keterangan', 'Atribut Perencanaan', 'Keterangan']],
    body: [
      ['Nama Satuan Pendidikan', analysis.metadata.schoolName, 'Tahun Perencanaan', `Tahun Anggaran ${analysis.metadata.targetYear}`],
      ['Jenjang', analysis.metadata.level, 'Fokus Program Akademik', analysis.metadata.focusProgram || '-'],
      ['Sumber Data', `Rapor Pendidikan Tahun ${analysis.metadata.reportYear} (Pembaruan: ${analysis.metadata.updatedDate || '-'})`, 'Referensi Lampiran', sourceUrl ? `${sourceFileName} (${sourceUrl})` : sourceFileName],
    ],
    margin: { left: ml, right: mr, bottom: mb },
    styles: { font: 'helvetica', fontSize: 7.4, cellPadding: 2.2, textColor: [30, 41, 59], lineColor: [203, 213, 225], lineWidth: 0.2 },
    headStyles: { fillColor: [11, 31, 58], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 34 }, 2: { fontStyle: 'bold', cellWidth: 34 } },
  });
  cursorY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY) + 6;

  // ── BAGIAN 2: RINGKASAN EKSEKUTIF & GRAFIK ─────────────────────────────────
  ensureSpace(45);
  cursorY = drawSectionHeading(doc, 2, 'RINGKASAN EKSEKUTIF & DIAGNOSIS TEMUAN KUNCI', ml, cursorY, contentWidth);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(30, 41, 59);
  for (const bullet of analysis.executiveSummary || []) {
    const lines = doc.splitTextToSize(`•  ${bullet}`, contentWidth - 2);
    ensureSpace(lines.length * 3.8 + 1.5);
    doc.text(lines, ml + 1, cursorY);
    cursorY += lines.length * 3.8 + 1.2;
  }

  const chartUrl = renderPriorityComparisonChart(analysis);
  if (chartUrl) {
    const ch = Math.min(54, contentWidth * (320 / 1040));
    const cw = ch * (1040 / 320);
    ensureSpace(ch + 4);
    cursorY += 2;
    doc.addImage(chartUrl, 'PNG', ml + (contentWidth - cw) / 2, cursorY, cw, ch);
    cursorY += ch + 5;
  } else {
    cursorY += 3;
  }

  // ── BAGIAN 3: MATRIKS IRB INDIKATOR PRIORITAS ──────────────────────────────
  ensureSpace(32);
  cursorY = drawSectionHeading(
    doc,
    3,
    `MATRIKS IDENTIFIKASI INDIKATOR PRIORITAS & AKAR MASALAH (SIKLUS IRB)`,
    ml,
    cursorY,
    contentWidth
  );

  autoTable(doc, {
    startY: cursorY,
    head: [[
      'Indikator Utama',
      `Capaian & Skor ${analysis.metadata.reportYear}`,
      `Tren vs ${analysis.metadata.reportYear - 1}`,
      'Akar Masalah (Level 2 & Pendukung)',
      'Analisis Akar Masalah Akademik',
    ]],
    body: (analysis.irbMatrix || []).map((row) => [
      `${row.code} ${row.indicator}`,
      `${formatStatusBadge(row.status)}\nSkor: ${row.scoreN}`,
      formatTrendBadge(row.trendLabel, row.delta),
      row.rootCause || '-',
      row.academicAnalysis || '-',
    ]),
    margin: { left: ml, right: mr, bottom: mb },
    styles: { font: 'helvetica', fontSize: 7.2, cellPadding: 2.1, textColor: [30, 41, 59], lineColor: [203, 213, 225], lineWidth: 0.2, valign: 'top' },
    headStyles: { fillColor: [11, 31, 58], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 1) {
        const txt = String(data.cell.raw || '');
        if (txt.includes('[BAIK]')) {
          data.cell.styles.fillColor = [220, 252, 231];
          data.cell.styles.textColor = [22, 101, 52];
          data.cell.styles.fontStyle = 'bold';
        } else if (txt.includes('[SEDANG]')) {
          data.cell.styles.fillColor = [254, 249, 195];
          data.cell.styles.textColor = [133, 77, 14];
          data.cell.styles.fontStyle = 'bold';
        } else if (txt.includes('[KURANG]')) {
          data.cell.styles.fillColor = [254, 226, 226];
          data.cell.styles.textColor = [153, 27, 27];
          data.cell.styles.fontStyle = 'bold';
        } else {
          data.cell.styles.fillColor = [241, 245, 249];
          data.cell.styles.textColor = [71, 85, 105];
          data.cell.styles.fontStyle = 'bold';
        }
      }
      if (data.section === 'body' && data.column.index === 2) {
        const txt = String(data.cell.raw || '');
        if (txt.includes('Naik')) {
          data.cell.styles.textColor = [22, 101, 52];
          data.cell.styles.fontStyle = 'bold';
        } else if (txt.includes('Turun')) {
          data.cell.styles.textColor = [153, 27, 27];
          data.cell.styles.fontStyle = 'bold';
        }
      }
    },
  });
  cursorY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY) + 6;

  // ── BAGIAN 4: 4 PILAR PROGRAM KERJA AKADEMIK ───────────────────────────────
  ensureSpace(32);
  cursorY = drawSectionHeading(
    doc,
    4,
    `RANCANGAN 4 PILAR PROGRAM KERJA AKADEMIK & SUPERVISI TAHUN ${analysis.metadata.targetYear}`,
    ml,
    cursorY,
    contentWidth
  );

  autoTable(doc, {
    startY: cursorY,
    head: [['Pilar Program Akademik', 'Indikator Sasaran', 'Strategi & Rincian Kegiatan Operasional', 'Jadwal & Pelaksana', 'Target Keberhasilan Terukur']],
    body: (analysis.fourPillars || []).map((p) => [
      p.pillar,
      p.targetIndicators,
      p.strategies,
      p.scheduleAndActor,
      p.measurableTarget,
    ]),
    margin: { left: ml, right: mr, bottom: mb },
    styles: { font: 'helvetica', fontSize: 7.2, cellPadding: 2.2, textColor: [30, 41, 59], lineColor: [203, 213, 225], lineWidth: 0.2, valign: 'top' },
    headStyles: { fillColor: [11, 31, 58], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: { 0: { fontStyle: 'bold' } },
  });
  cursorY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY) + 6;

  // ── BAGIAN 5: LEMBAR KERJA RKJP ────────────────────────────────────────────
  ensureSpace(32);
  cursorY = drawSectionHeading(
    doc,
    5,
    `LEMBAR KERJA RENCANA KERJA JANGKA PENDEK (RKJP) TAHUN ${analysis.metadata.targetYear}`,
    ml,
    cursorY,
    contentWidth
  );

  autoTable(doc, {
    startY: cursorY,
    head: [['No', 'Identifikasi (Indikator Prioritas)', 'Akar Masalah', 'Kegiatan Benahi', 'Penjelasan Implementasi Kegiatan', 'Biaya?']],
    body: (analysis.rkjpRows || []).map((r, i) => [
      r.no || i + 1,
      r.identification,
      r.rootCause,
      r.benahiActivity,
      r.implementationExplanation,
      r.needsBudget || 'Ya',
    ]),
    margin: { left: ml, right: mr, bottom: mb },
    styles: { font: 'helvetica', fontSize: 7, cellPadding: 2, textColor: [30, 41, 59], lineColor: [203, 213, 225], lineWidth: 0.2, valign: 'top' },
    headStyles: { fillColor: [11, 31, 58], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: { 0: { cellWidth: 8, halign: 'center' }, 5: { cellWidth: 14, halign: 'center', fontStyle: 'bold' } },
  });
  cursorY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY) + 6;

  // ── BAGIAN 6: LEMBAR KERJA RANCANGAN ARKAS ─────────────────────────────────
  ensureSpace(32);
  cursorY = drawSectionHeading(
    doc,
    6,
    `LEMBAR KERJA RANCANGAN ARKAS TAHUN ANGGARAN ${analysis.metadata.targetYear}`,
    ml,
    cursorY,
    contentWidth
  );

  const arkasBody = (analysis.arkasRows || []).map((r, i) => [
    r.no || i + 1,
    r.benahiActivity,
    r.implementationExplanation,
    r.officialArkasName,
    r.itemDescription,
    r.month,
    r.volumeUnit,
    formatRupiah(r.estimatedTotal),
  ]);
  const totalBudget =
    analysis.totalEstimatedBudget ||
    (analysis.arkasRows || []).reduce((acc, r) => acc + (Number(r.estimatedTotal) || 0), 0);

  autoTable(doc, {
    startY: cursorY,
    head: [[
      'No',
      'Kegiatan Benahi (RKJP)',
      'Penjelasan Implementasi',
      'Padanan Kegiatan ARKAS Resmi',
      'Uraian Barang/Jasa',
      'Bulan',
      'Vol & Satuan',
      'Estimasi (Rp)',
    ]],
    body: arkasBody,
    foot: [[
      { content: `TOTAL ESTIMASI ANGGARAN (${analysis.budgetNote || 'Simulasi Estimasi BOSP Reguler'})`, colSpan: 7, styles: { halign: 'right', fontStyle: 'bold' } },
      { content: formatRupiah(totalBudget), styles: { halign: 'right', fontStyle: 'bold' } },
    ]],
    margin: { left: ml, right: mr, bottom: mb },
    styles: { font: 'helvetica', fontSize: 6.7, cellPadding: 1.9, textColor: [30, 41, 59], lineColor: [203, 213, 225], lineWidth: 0.2, valign: 'top' },
    headStyles: { fillColor: [11, 31, 58], textColor: [255, 255, 255], fontStyle: 'bold' },
    footStyles: { fillColor: [241, 245, 249], textColor: [11, 31, 58], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 7, halign: 'center' },
      5: { cellWidth: 16, halign: 'center' },
      6: { cellWidth: 18, halign: 'center' },
      7: { cellWidth: 24, halign: 'right' },
    },
  });
  cursorY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY) + 7;

  // ── BAGIAN 7: CATATAN IMPLEMENTASI & PENGESAHAN ────────────────────────────
  ensureSpace(64);
  cursorY = drawSectionHeading(doc, 7, 'CATATAN IMPLEMENTASI, PENGESAHAN & LAMPIRAN DOKUMEN SUMBER', ml, cursorY, contentWidth);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);
  for (const note of analysis.implementationNotes || []) {
    const lines = doc.splitTextToSize(`•  ${note}`, contentWidth - 2);
    ensureSpace(lines.length * 3.8 + 1.5);
    doc.text(lines, ml + 1, cursorY);
    cursorY += lines.length * 3.8 + 1;
  }

  // Blok Pengesahan: Ketua Komite Sekolah (Kiri) & Kepala Satuan Pendidikan (Kanan + Stempel menimpa kiri)
  ensureSpace(48);
  cursorY += 5;
  const loc = (settings.signatureLocation || 'Jakarta').trim();
  const dateStr = formatTanggalID(settings.signatureDate || getTodayISO());
  const leftX = ml + 10;
  const rightX = pageWidth - mr - 78;
  const blockY = cursorY;

  if (settings.showStamp !== false) {
    const stampSize = Math.max(26, Math.min(40, settings.stampSizeMm || 35));
    const stampUrl =
      settings.stampMode === 'unggah' && settings.stampCustomDataUrl?.trim()
        ? settings.stampCustomDataUrl.trim()
        : generateSchoolStampDataUrl(settings);
    if (stampUrl) {
      try {
        doc.addImage(
          stampUrl,
          detectImgFmt(stampUrl),
          Math.max(ml + 4, rightX - stampSize * 0.44),
          blockY + 1,
          stampSize,
          stampSize
        );
      } catch {
        // ignore
      }
    }
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(30, 41, 59);
  doc.text(`${loc}, ${dateStr}`, rightX, blockY);
  const tY = blockY + 4.5;

  // Kiri: Ketua Komite Sekolah
  doc.text('Menyetujui,', leftX, tY);
  doc.setFont('helvetica', 'bold');
  doc.text('Ketua Komite Sekolah,', leftX, tY + 4.3);
  const komiteName = committeeChairName.trim() || '( .................................... )';
  doc.text(komiteName, leftX, tY + 23.5);
  if (committeeChairName.trim()) {
    doc.setLineWidth(0.3);
    doc.line(leftX, tY + 24.4, leftX + doc.getTextWidth(komiteName), tY + 24.4);
  }

  // Kanan: Kepala Satuan Pendidikan
  doc.setFont('helvetica', 'normal');
  doc.text('Mengetahui,', rightX, tY);
  doc.setFont('helvetica', 'bold');
  doc.text(settings.principalTitle || `Kepala ${analysis.metadata.schoolName || 'SMP Negeri 97 Jakarta'},`, rightX, tY + 4.3);
  if (settings.principalSignatureDataUrl?.trim()) {
    try {
      doc.addImage(settings.principalSignatureDataUrl.trim(), detectImgFmt(settings.principalSignatureDataUrl.trim()), rightX + 2, tY + 5.8, 42, 16);
    } catch {
      // ignore
    }
  }
  const pName = (settings.principalName || 'AGUS SULAMTO, M.Pd').trim();
  doc.text(pName, rightX, tY + 23.5);
  doc.setLineWidth(0.35);
  doc.line(rightX, tY + 24.4, rightX + doc.getTextWidth(pName), tY + 24.4);
  if (settings.principalNip?.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.text(settings.principalNip.trim(), rightX, tY + 28.1);
  }

  // ── LAMPIRAN RESMI: REKAPITULASI SKOR MENTAH SELURUH INDIKATOR ─────────────
  doc.addPage();
  cursorY = mt + 2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(11, 31, 58);
  doc.text('LAMPIRAN: BUKTI AUTENTIKASI & REKAPITULASI SKOR MENTAH RAPOR PENDIDIKAN', ml, cursorY);
  cursorY += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Dokumen Sumber: ${sourceFileName}${sourceUrl ? `  |  Tautan: ${sourceUrl}` : ''}`, ml, cursorY, {
    maxWidth: contentWidth,
  });
  cursorY += 6;

  autoTable(doc, {
    startY: cursorY,
    head: [['Kode', 'Nama Indikator', 'Lvl', `Skor ${analysis.metadata.reportYear}`, `Skor ${analysis.metadata.reportYear - 1}`, 'Delta', 'Label Capaian']],
    body: rawIndicators.map((ind) => [
      ind.code,
      ind.indicator,
      ind.level,
      ind.scoreN,
      ind.scorePrev,
      ind.delta,
      formatStatusBadge(ind.statusLabel),
    ]),
    margin: { left: ml, right: mr, bottom: mb },
    styles: { font: 'helvetica', fontSize: 6.7, cellPadding: 1.7, textColor: [30, 41, 59], lineColor: [203, 213, 225], lineWidth: 0.2 },
    headStyles: { fillColor: [11, 31, 58], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 16, fontStyle: 'bold' },
      2: { cellWidth: 9, halign: 'center' },
      3: { cellWidth: 22, halign: 'center' },
      4: { cellWidth: 22, halign: 'center' },
      5: { cellWidth: 18, halign: 'center' },
      6: { cellWidth: 32, halign: 'center' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 6) {
        const txt = String(data.cell.raw || '');
        if (txt.includes('[BAIK]')) {
          data.cell.styles.textColor = [22, 101, 52];
          data.cell.styles.fontStyle = 'bold';
        } else if (txt.includes('[SEDANG]')) {
          data.cell.styles.textColor = [133, 77, 14];
          data.cell.styles.fontStyle = 'bold';
        } else if (txt.includes('[KURANG]')) {
          data.cell.styles.textColor = [153, 27, 27];
          data.cell.styles.fontStyle = 'bold';
        }
      }
    },
  });

  // Footer pagination on every page
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(ml, pageHeight - 10, pageWidth - mr, pageHeight - 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Analisis Rapor Pendidikan ${analysis.metadata.reportYear} & Program ${analysis.metadata.targetYear} · ${analysis.metadata.schoolName}`,
      ml,
      pageHeight - 6
    );
    doc.text(`Halaman ${i} dari ${totalPages}`, pageWidth - mr, pageHeight - 6, { align: 'right' });
  }

  const safeSlug = (analysis.metadata.schoolName || 'smpn-97')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 36);
  doc.save(`analisis-rapor-pendidikan-${analysis.metadata.reportYear}-${safeSlug}.pdf`);
}
