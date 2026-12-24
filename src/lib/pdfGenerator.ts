import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { PdfExportSettings } from '../types/academic';
import { formatTanggalID, getTodayISO, SCHOOL_LOGO_URL } from './format';
import { generateSchoolStampDataUrl } from './stampGenerator';

const PDF_SETTINGS_STORAGE_KEY = 'lentera97_pdf_kop_settings_v2';

export const DEFAULT_PDF_SETTINGS: PdfExportSettings = {
  paperSize: 'A4',
  customWidthMm: 210,
  customHeightMm: 297,
  orientation: 'portrait',
  marginTopMm: 18,
  marginBottomMm: 20,
  marginLeftMm: 20,
  marginRightMm: 20,
  showHeader: true,
  showLogo: true,
  unitIdentity: 'Wakil Kepala Sekolah Bidang Kurikulum',
  showFooter: true,
  pageNumberPosition: 'kanan',
  academicYearLabel: '2026/2027',
  headerAgencyLine: 'PEMERINTAH PROVINSI DAERAH KHUSUS IBUKOTA JAKARTA',
  headerSubAgencyLine: 'DINAS PENDIDIKAN',
  schoolName: 'SMP NEGERI 97 JAKARTA',
  schoolAddress: 'Jl. Galur Sari Raya, Utan Kayu Selatan, Kec. Matraman, Jakarta Timur 13120',
  schoolContact: 'NPSN 20103586 · Lentera Akademik 97 · Tahun Pelajaran 2026/2027',
  headerLayout: 'tengah',
  headerRuleStyle: 'ganda',
  customLogoDataUrl: '',
  repeatHeaderOnAllPages: false,
  showSignatureBlock: true,
  signatureLayout: 'keduanya',
  signatureLocation: 'Jakarta',
  signatureDate: getTodayISO(),
  principalTitle: 'Kepala SMP Negeri 97 Jakarta,',
  principalName: 'AGUS SULAMTO, M.Pd',
  principalNip: 'NIP. 197208151998021001',
  authorTitle: 'Wakil Kepala Sekolah Bidang Kurikulum,',
  authorName: '',
  authorNip: '',
  principalSignatureDataUrl: '',
  authorSignatureDataUrl: '',
  showStamp: true,
  stampMode: 'otomatis',
  stampCustomDataUrl: '',
  stampTopText: 'PEMERINTAH PROVINSI DKI JAKARTA',
  stampCenterText: 'SMPN 97',
  stampBottomText: 'DINAS PENDIDIKAN',
  stampColor: '#2E2E8F',
  stampOpacity: 0.72,
  stampPosition: 'kiri',
  stampSizeMm: 38,
};

export function loadSavedPdfSettings(academicYearLabel?: string): PdfExportSettings {
  try {
    const raw = localStorage.getItem(PDF_SETTINGS_STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_PDF_SETTINGS,
        academicYearLabel: academicYearLabel || DEFAULT_PDF_SETTINGS.academicYearLabel,
        schoolContact: `Lentera Akademik 97 · Tahun Pelajaran ${academicYearLabel || DEFAULT_PDF_SETTINGS.academicYearLabel}`,
      };
    }
    const parsed = JSON.parse(raw) as Partial<PdfExportSettings>;
    return {
      ...DEFAULT_PDF_SETTINGS,
      ...parsed,
      academicYearLabel: academicYearLabel || parsed.academicYearLabel || DEFAULT_PDF_SETTINGS.academicYearLabel,
    };
  } catch {
    return {
      ...DEFAULT_PDF_SETTINGS,
      academicYearLabel: academicYearLabel || DEFAULT_PDF_SETTINGS.academicYearLabel,
    };
  }
}

export function savePdfSettings(settings: PdfExportSettings): void {
  try {
    localStorage.setItem(PDF_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Abaikan jika penyimpanan peramban penuh
  }
}

export function resetSavedPdfSettings(): void {
  try {
    localStorage.removeItem(PDF_SETTINGS_STORAGE_KEY);
  } catch {
    // Abaikan
  }
}

export function getPaperDimensionsMm(settings: PdfExportSettings): { widthMm: number; heightMm: number } {
  let rawW = 210;
  let rawH = 297;
  switch (settings.paperSize) {
    case 'A3':
      rawW = 297;
      rawH = 420;
      break;
    case 'F4':
      rawW = 215;
      rawH = 330; // Folio Indonesia
      break;
    case 'Letter':
      rawW = 215.9;
      rawH = 279.4;
      break;
    case 'Custom':
      rawW = Math.max(100, Math.min(600, settings.customWidthMm || 210));
      rawH = Math.max(100, Math.min(800, settings.customHeightMm || 297));
      break;
    case 'A4':
    default:
      rawW = 210;
      rawH = 297;
      break;
  }
  if (settings.orientation === 'landscape') {
    return { widthMm: Math.max(rawW, rawH), heightMm: Math.min(rawW, rawH) };
  }
  return { widthMm: Math.min(rawW, rawH), heightMm: Math.max(rawW, rawH) };
}

async function loadImageAsDataUrl(src: string): Promise<string | null> {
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

function detectImageFormat(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) return 'JPEG';
  if (dataUrl.startsWith('data:image/webp')) return 'WEBP';
  return 'PNG';
}

export interface PdfTableBlock {
  title?: string;
  headers: string[];
  rows: (string | number)[][];
  rowStyles?: ({ fillColor?: [number, number, number]; textColor?: [number, number, number] } | null)[];
}

export interface ExportDocumentPdfOptions {
  title: string;
  subtitle?: string;
  bodyText?: string;
  tables?: PdfTableBlock[];
  settings: PdfExportSettings;
  fileName?: string;
}

function drawHeaderRule(
  doc: jsPDF,
  style: PdfExportSettings['headerRuleStyle'],
  ml: number,
  pageWidth: number,
  mr: number,
  y: number
) {
  if (style === 'tunggal') {
    doc.setDrawColor(11, 31, 58);
    doc.setLineWidth(0.5);
    doc.line(ml, y, pageWidth - mr, y);
  } else if (style === 'aksen_emas') {
    doc.setDrawColor(11, 31, 58);
    doc.setLineWidth(0.75);
    doc.line(ml, y, pageWidth - mr, y);
    doc.setDrawColor(201, 154, 46);
    doc.setLineWidth(0.35);
    doc.line(ml, y + 1.2, pageWidth - mr, y + 1.2);
  } else {
    // Klasik ganda (tebal + tipis) standar surat dinas Indonesia
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.85);
    doc.line(ml, y, pageWidth - mr, y);
    doc.setLineWidth(0.25);
    doc.line(ml, y + 1.3, pageWidth - mr, y + 1.3);
  }
}

function drawSchoolHeader(
  doc: jsPDF,
  settings: PdfExportSettings,
  logoData: string | null,
  ml: number,
  mr: number,
  mt: number,
  pageWidth: number,
  compact = false
): number {
  const layout = settings.headerLayout || 'tengah';
  const schoolName = (settings.schoolName || 'SMP NEGERI 97 JAKARTA').trim();
  const agency = (settings.headerAgencyLine || '').trim();
  const subAgency = (settings.headerSubAgencyLine || '').trim();
  const unit = (settings.unitIdentity || '').trim();
  const address = (settings.schoolAddress || '').trim();
  const contact = (settings.schoolContact || '').trim();
  const ruleStyle = settings.headerRuleStyle || 'ganda';

  const startY = mt;

  if (compact) {
    if (logoData) {
      doc.addImage(logoData, detectImageFormat(logoData), ml, startY, 9, 9);
    }
    const xText = logoData ? ml + 12 : ml;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(11, 31, 58);
    doc.text(schoolName, xText, startY + 3.8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(unit || `Tahun Pelajaran ${settings.academicYearLabel}`, xText, startY + 7.6);
    drawHeaderRule(doc, ruleStyle, ml, pageWidth, mr, startY + 10.5);
    return startY + 16;
  }

  if (layout === 'tengah') {
    // Logo di sebelah kiri, seluruh tulisan kop surat rata tengah terhadap lebar halaman penuh
    const logoSize = logoData ? 19.5 : 0;
    const textCenterX = pageWidth / 2;
    const maxTextWidth = pageWidth - ml - mr - (logoData ? (logoSize + 4) * 2 : 0);
    let y = startY + 3.5;

    if (agency) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 41, 59);
      const lines = doc.splitTextToSize(agency, Math.max(80, maxTextWidth));
      doc.text(lines, textCenterX, y, { align: 'center' });
      y += lines.length * 3.8;
    }
    if (subAgency) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(30, 41, 59);
      doc.text(subAgency, textCenterX, y, { align: 'center' });
      y += 4.3;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13.5);
    doc.setTextColor(11, 31, 58);
    doc.text(schoolName, textCenterX, y + 0.5, { align: 'center' });
    y += 5.1;

    if (unit) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(51, 65, 85);
      doc.text(unit, textCenterX, y, { align: 'center' });
      y += 3.9;
    }
    if (address) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(71, 85, 105);
      const lines = doc.splitTextToSize(address, Math.max(85, maxTextWidth + 16));
      doc.text(lines, textCenterX, y, { align: 'center' });
      y += lines.length * 3.4;
    }
    if (contact) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.4);
      doc.setTextColor(100, 116, 139);
      const lines = doc.splitTextToSize(contact, Math.max(85, maxTextWidth + 16));
      doc.text(lines, textCenterX, y, { align: 'center' });
      y += lines.length * 3.3;
    }

    const blockBottom = Math.max(y, startY + (logoData ? logoSize + 2 : 16));
    if (logoData) {
      const logoY = startY + Math.max(0, (blockBottom - startY - logoSize - 2) / 2);
      doc.addImage(logoData, detectImageFormat(logoData), ml, logoY, logoSize, logoSize);
    }

    const ruleY = blockBottom + 1.5;
    drawHeaderRule(doc, ruleStyle, ml, pageWidth, mr, ruleY);
    return ruleY + 8.5;
  }

  // Modern left-aligned layout
  const logoSize = logoData ? 18 : 0;
  const textX = logoData ? ml + logoSize + 4.5 : ml;
  const maxTextWidth = pageWidth - textX - mr;
  let y = startY + 3.8;

  if (agency || subAgency) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    const topLine = [agency, subAgency].filter(Boolean).join(' · ');
    const lines = doc.splitTextToSize(topLine, maxTextWidth);
    doc.text(lines, textX, y);
    y += lines.length * 3.5;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(11, 31, 58);
  doc.text(schoolName, textX, y + 0.5);
  y += 4.9;

  if (unit) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(51, 65, 85);
    doc.text(unit, textX, y);
    y += 4.1;
  }

  const subMeta = [address, contact].filter(Boolean).join('  ·  ');
  if (subMeta) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.6);
    doc.setTextColor(100, 116, 139);
    const lines = doc.splitTextToSize(subMeta, maxTextWidth);
    doc.text(lines, textX, y);
    y += lines.length * 3.4;
  }

  const blockBottom = Math.max(y, startY + (logoData ? logoSize + 2 : 16));
  if (logoData) {
    const logoY = startY + Math.max(0, (blockBottom - startY - logoSize - 2) / 2);
    doc.addImage(logoData, detectImageFormat(logoData), ml, logoY, logoSize, logoSize);
  }

  const ruleY = blockBottom + 1.5;
  drawHeaderRule(doc, ruleStyle, ml, pageWidth, mr, ruleY);
  return ruleY + 8.5;
}

export async function buildPdfDocument(
  options: ExportDocumentPdfOptions
): Promise<{ doc: jsPDF; pageCount: number; safeFileName: string }> {
  const { title, subtitle, bodyText, tables = [], settings, fileName } = options;
  const { widthMm, heightMm } = getPaperDimensionsMm(settings);
  const orientation = settings.orientation === 'landscape' ? 'landscape' : 'portrait';

  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format: [widthMm, heightMm],
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const ml = Math.max(8, Math.min(50, settings.marginLeftMm));
  const mr = Math.max(8, Math.min(50, settings.marginRightMm));
  const mt = Math.max(10, Math.min(50, settings.marginTopMm));
  const mb = Math.max(12, Math.min(50, settings.marginBottomMm));
  const contentWidth = pageWidth - ml - mr;

  const chosenLogoSrc = settings.customLogoDataUrl?.trim() || SCHOOL_LOGO_URL;
  const logoData = settings.showHeader && settings.showLogo ? await loadImageAsDataUrl(chosenLogoSrc) : null;

  let cursorY = mt;

  // Header (kop surat) on first page
  if (settings.showHeader) {
    cursorY = drawSchoolHeader(doc, settings, logoData, ml, mr, mt, pageWidth, false);
  }

  const ensureSpace = (neededMm: number) => {
    if (cursorY + neededMm > pageHeight - mb - 6) {
      doc.addPage();
      cursorY = settings.showHeader && settings.repeatHeaderOnAllPages
        ? drawSchoolHeader(doc, settings, logoData, ml, mr, mt, pageWidth, true)
        : mt;
    }
  };

  // Document Title Block
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  const titleLines = doc.splitTextToSize(title || 'Dokumen Akademik', contentWidth);
  doc.text(titleLines, ml, cursorY);
  cursorY += titleLines.length * 5.8;

  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(71, 85, 105);
    const subLines = doc.splitTextToSize(subtitle, contentWidth);
    doc.text(subLines, ml, cursorY);
    cursorY += subLines.length * 4.4 + 4;
  } else {
    cursorY += 4;
  }

  // Prose Body
  if (bodyText && bodyText.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(30, 41, 59);
    const paragraphs = bodyText.replace(/\r/g, '').split('\n');
    for (const para of paragraphs) {
      ensureSpace(7);
      const trimmed = para.trim();
      if (!trimmed) {
        cursorY += 2.8;
        continue;
      }
      const isHeading = trimmed.startsWith('# ') || trimmed.startsWith('## ');
      if (isHeading) {
        const cleanHeading = trimmed.replace(/^#+\s*/, '');
        cursorY += 2;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.8);
        doc.setTextColor(11, 31, 58);
        const hLines = doc.splitTextToSize(cleanHeading, contentWidth);
        ensureSpace(hLines.length * 5 + 2);
        doc.text(hLines, ml, cursorY);
        cursorY += hLines.length * 5 + 1.5;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.setTextColor(30, 41, 59);
      } else if (trimmed.startsWith('- ') || trimmed.startsWith('• ')) {
        const bulletText = trimmed.slice(2).trim();
        const wrapped = doc.splitTextToSize(bulletText, contentWidth - 5);
        for (let idx = 0; idx < wrapped.length; idx++) {
          ensureSpace(5.5);
          if (idx === 0) doc.text('•', ml + 1, cursorY);
          doc.text(wrapped[idx], ml + 5, cursorY);
          cursorY += 4.9;
        }
      } else {
        const wrapped = doc.splitTextToSize(para, contentWidth);
        for (const line of wrapped) {
          ensureSpace(5.5);
          doc.text(line, ml, cursorY);
          cursorY += 4.9;
        }
      }
    }
    cursorY += 5;
  }

  // Multi-page AutoTables
  const tableTopMargin =
    settings.showHeader && settings.repeatHeaderOnAllPages ? mt + 17 : mt;

  for (const tbl of tables) {
    if (!tbl.rows.length) continue;
    if (tbl.title) {
      ensureSpace(16);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(11, 31, 58);
      doc.text(tbl.title, ml, cursorY);
      cursorY += 4;
    }

    autoTable(doc, {
      startY: cursorY,
      head: [tbl.headers],
      body: tbl.rows.map((r) => r.map((c) => String(c ?? '-'))),
      margin: { top: tableTopMargin, bottom: mb + 6, left: ml, right: mr },
      styles: {
        font: 'helvetica',
        fontSize: 8.5,
        cellPadding: 2.6,
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [11, 31, 58],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      alternateRowStyles: {
        fillColor: [246, 248, 251],
      },
      rowPageBreak: 'avoid',
      showHead: 'everyPage',
      didParseCell: tbl.rowStyles
        ? (data) => {
            if (data.section === 'body') {
              const rs = tbl.rowStyles?.[data.row.index];
              if (rs?.fillColor) data.cell.styles.fillColor = rs.fillColor;
              if (rs?.textColor) data.cell.styles.textColor = rs.textColor;
            }
          }
        : undefined,
    });

    const lastAutoTable = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
    cursorY = (lastAutoTable?.finalY ?? cursorY) + 8;
  }

  // Signature Block: mendukung keduanya (Wakasek kiri + Kepsek kanan), hanya Kepsek, atau hanya Wakasek
  if (settings.showSignatureBlock) {
    ensureSpace(54);
    cursorY += 8;
    const loc = (settings.signatureLocation || 'Jakarta').trim();
    const dateLabel = formatTanggalID(settings.signatureDate || getTodayISO());
    const sigLayout = settings.signatureLayout || 'keduanya';
    const colW = contentWidth / 2;
    const leftX = ml;
    const rightX = ml + colW + 10;

    const showPrincipal = sigLayout === 'keduanya' || sigLayout === 'kepsek_saja';
    const showWakasek = sigLayout === 'keduanya' || sigLayout === 'wakasek_saja';
    const principalX = sigLayout === 'kepsek_saja' ? rightX : rightX;
    const wakasekX = sigLayout === 'wakasek_saja' ? rightX : leftX;

    const blockStartY = cursorY;

    // Stempel diletakkan sedikit di atas/kiri tanda tangan Kepala Sekolah sehingga menimpa sisi kiri seperti contoh resmi
    if (settings.showStamp && showPrincipal) {
      const stampSize = Math.max(26, Math.min(48, settings.stampSizeMm || 38));
      const stampDataUrl =
        settings.stampMode === 'unggah' && settings.stampCustomDataUrl?.trim()
          ? settings.stampCustomDataUrl.trim()
          : generateSchoolStampDataUrl(settings);
      if (stampDataUrl) {
        const stampX = Math.max(ml - 2, principalX - stampSize * 0.44);
        const stampY = blockStartY + 1;
        try {
          if (settings.stampMode === 'unggah' && typeof settings.stampOpacity === 'number') {
            const gState = (doc as unknown as { GState?: new (opts: { opacity: number }) => unknown }).GState;
            if (gState) {
              (doc as unknown as { setGState: (gs: unknown) => void }).setGState(
                new gState({ opacity: Math.max(0.2, Math.min(1, settings.stampOpacity)) })
              );
              doc.addImage(stampDataUrl, detectImageFormat(stampDataUrl), stampX, stampY, stampSize, stampSize);
              (doc as unknown as { setGState: (gs: unknown) => void }).setGState(new gState({ opacity: 1 }));
            } else {
              doc.addImage(stampDataUrl, detectImageFormat(stampDataUrl), stampX, stampY, stampSize, stampSize);
            }
          } else {
            doc.addImage(stampDataUrl, detectImageFormat(stampDataUrl), stampX, stampY, stampSize, stampSize);
          }
        } catch {
          // Abaikan jika gambar stempel korup
        }
      }
    }

    // Tanggal di kanan atas blok tanda tangan
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(30, 41, 59);
    doc.text(`${loc}, ${dateLabel}`, rightX, blockStartY);
    const titleY = blockStartY + 5.2;

    if (showWakasek) {
      doc.setFont('helvetica', 'normal');
      doc.text(
        sigLayout === 'keduanya' ? 'Mengetahui / Penyusun,' : 'Yang membuat,',
        wakasekX,
        titleY
      );
      doc.setFont('helvetica', 'bold');
      doc.text(
        settings.authorTitle || 'Wakil Kepala Sekolah Bidang Kurikulum,',
        wakasekX,
        titleY + 4.8
      );
      if (settings.authorSignatureDataUrl?.trim()) {
        try {
          doc.addImage(
            settings.authorSignatureDataUrl.trim(),
            detectImageFormat(settings.authorSignatureDataUrl.trim()),
            wakasekX + 2,
            titleY + 6.5,
            44,
            17
          );
        } catch {
          // ignore
        }
      }
      const nameY = titleY + 27;
      const wName = (settings.authorName || '').trim() || '( .................................... )';
      doc.setFont('helvetica', 'bold');
      doc.text(wName, wakasekX, nameY);
      if (settings.authorName?.trim()) {
        const wLen = doc.getTextWidth(wName);
        doc.setLineWidth(0.3);
        doc.line(wakasekX, nameY + 1, wakasekX + wLen, nameY + 1);
      }
      if (settings.authorNip?.trim()) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.8);
        doc.text(settings.authorNip.trim(), wakasekX, nameY + 4.8);
        doc.setFontSize(9.5);
      }
    }

    if (showPrincipal) {
      doc.setFont('helvetica', 'normal');
      doc.text(
        sigLayout === 'keduanya' ? 'Mengetahui,' : ' ',
        principalX,
        titleY
      );
      doc.setFont('helvetica', 'bold');
      doc.text(
        settings.principalTitle || 'Kepala SMP Negeri 97 Jakarta,',
        principalX,
        titleY + 4.8
      );
      if (settings.principalSignatureDataUrl?.trim()) {
        try {
          doc.addImage(
            settings.principalSignatureDataUrl.trim(),
            detectImageFormat(settings.principalSignatureDataUrl.trim()),
            principalX + 2,
            titleY + 6.5,
            46,
            18
          );
        } catch {
          // ignore
        }
      }
      const nameY = titleY + 27;
      const pName = (settings.principalName || 'AGUS SULAMTO, M.Pd').trim();
      doc.setFont('helvetica', 'bold');
      doc.text(pName, principalX, nameY);
      const pLen = doc.getTextWidth(pName);
      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.35);
      doc.line(principalX, nameY + 1, principalX + pLen, nameY + 1);
      if (settings.principalNip?.trim()) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.8);
        doc.setTextColor(30, 41, 59);
        doc.text(settings.principalNip.trim(), principalX, nameY + 4.8);
      }
    }

    cursorY = titleY + 35;
  }

  // Compact header on continuation pages that didn't get drawn via ensureSpace (e.g. AutoTable breaks)
  const totalPages = doc.getNumberOfPages();
  const createdStr = formatTanggalID(new Date());
  const schoolLabel = (settings.schoolName || 'SMP Negeri 97 Jakarta').trim();

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    if (i > 1 && settings.showHeader && settings.repeatHeaderOnAllPages) {
      drawSchoolHeader(doc, settings, logoData, ml, mr, mt, pageWidth, true);
    }
    if (settings.showFooter) {
      const footerLineY = pageHeight - mb + 2;
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.25);
      doc.line(ml, footerLineY, pageWidth - mr, footerLineY);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);

      const leftText = `${(title || 'Dokumen').slice(0, 44)}  ·  ${schoolLabel}  ·  TP ${settings.academicYearLabel}`;
      const dateText = `Dibuat: ${createdStr}`;
      const pageLabel = `Halaman ${i} dari ${totalPages}`;

      const textY = footerLineY + 4.5;
      if (settings.pageNumberPosition === 'kiri') {
        doc.text(pageLabel, ml, textY);
        doc.text(`${leftText}  ·  ${dateText}`, pageWidth - mr, textY, { align: 'right' });
      } else if (settings.pageNumberPosition === 'tengah') {
        doc.text(leftText, ml, textY);
        doc.text(pageLabel, pageWidth / 2, textY, { align: 'center' });
        doc.text(dateText, pageWidth - mr, textY, { align: 'right' });
      } else {
        doc.text(`${leftText}  ·  ${dateText}`, ml, textY);
        doc.text(pageLabel, pageWidth - mr, textY, { align: 'right' });
      }
    }
  }

  const safeFileName = (fileName || title || 'dokumen-lentera-97')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);

  return { doc, pageCount: totalPages, safeFileName: safeFileName || 'dokumen-lentera-97' };
}

export async function generateProfessionalPdf(options: ExportDocumentPdfOptions): Promise<void> {
  const { doc, safeFileName } = await buildPdfDocument(options);
  doc.save(`${safeFileName}.pdf`);
}

export async function generatePdfPreviewBlob(
  options: ExportDocumentPdfOptions
): Promise<{ blobUrl: string; pageCount: number; safeFileName: string }> {
  const { doc, pageCount, safeFileName } = await buildPdfDocument(options);
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  return { blobUrl, pageCount, safeFileName };
}
