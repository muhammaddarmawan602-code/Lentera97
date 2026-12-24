import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Eye,
  FileText,
  ImagePlus,
  Loader2,
  Printer,
  RotateCcw,
  Save,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { PdfExportSettings } from '../types/academic';
import { formatTanggalID, getTodayISO, SCHOOL_LOGO_URL } from '../lib/format';
import {
  DEFAULT_PDF_SETTINGS,
  generatePdfPreviewBlob,
  generateProfessionalPdf,
  getPaperDimensionsMm,
  PdfTableBlock,
  resetSavedPdfSettings,
  savePdfSettings,
} from '../lib/pdfGenerator';
import { generateSchoolStampDataUrl } from '../lib/stampGenerator';
import { SignaturePad } from './SignaturePad';
import { btnGoldCls, btnPrimaryCls, btnSecondaryCls, inputCls, labelCls, Modal } from './ui/Primitives';

type ControlTab = 'kop' | 'layout' | 'ttd';
type PreviewMode = 'kertas' | 'pdf';

export function PdfStudioModal({
  open,
  onClose,
  title,
  subtitle,
  bodyText,
  tables,
  settings,
  onChangeSettings,
  onNotify,
  fileName,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  bodyText?: string;
  tables?: PdfTableBlock[];
  settings: PdfExportSettings;
  onChangeSettings: (next: PdfExportSettings) => void;
  onNotify: (msg: string, type?: 'sukses' | 'error' | 'info') => void;
  fileName?: string;
}) {
  const [controlTab, setControlTab] = useState<ControlTab>('kop');
  const [previewMode, setPreviewMode] = useState<PreviewMode>('kertas');
  const [zoom, setZoom] = useState(0.85);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [pdfPageCount, setPdfPageCount] = useState<number>(1);
  const [generatingPreview, setGeneratingPreview] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [printing, setPrinting] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const hiddenPrintFrameRef = useRef<HTMLIFrameElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stampInputRef = useRef<HTMLInputElement | null>(null);

  const paperDims = useMemo(() => getPaperDimensionsMm(settings), [settings]);
  const logoPreviewSrc = settings.customLogoDataUrl?.trim() || SCHOOL_LOGO_URL;
  const stampPreviewSrc = useMemo(() => {
    if (!settings.showStamp) return '';
    return generateSchoolStampDataUrl(settings);
  }, [
    settings.showStamp,
    settings.stampMode,
    settings.stampCustomDataUrl,
    settings.stampTopText,
    settings.stampCenterText,
    settings.stampBottomText,
    settings.stampColor,
    settings.stampOpacity,
  ]);

  // Bangun pratinjau PDF asli dengan debounce agar tidak berat saat mengetik
  useEffect(() => {
    if (!open || previewMode !== 'pdf') return;
    let cancelled = false;
    let createdUrl: string | null = null;

    const timer = setTimeout(async () => {
      setGeneratingPreview(true);
      try {
        const res = await generatePdfPreviewBlob({
          title,
          subtitle,
          bodyText,
          tables,
          settings,
          fileName,
        });
        createdUrl = res.blobUrl;
        if (!cancelled) {
          setPdfBlobUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return res.blobUrl;
          });
          setPdfPageCount(res.pageCount);
        } else {
          URL.revokeObjectURL(res.blobUrl);
        }
      } catch {
        if (!cancelled) onNotify('Pratinjau PDF asli gagal dibuat.', 'error');
      } finally {
        if (!cancelled) setGeneratingPreview(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (createdUrl && createdUrl !== pdfBlobUrl) {
        // dibersihkan saat unmount atau replace
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, previewMode, title, subtitle, bodyText, settings, fileName]);

  // Bersihkan ObjectURL saat modal ditutup
  useEffect(() => {
    if (!open && pdfBlobUrl) {
      URL.revokeObjectURL(pdfBlobUrl);
      setPdfBlobUrl(null);
    }
  }, [open, pdfBlobUrl]);

  // Estimasi jumlah halaman sederhana pada mode Pratinjau Kertas
  const estimatedPages = useMemo(() => {
    const usableH = Math.max(80, paperDims.heightMm - settings.marginTopMm - settings.marginBottomMm);
    const lines = (bodyText || '').replace(/\r/g, '').split('\n');
    const usableW = Math.max(60, paperDims.widthMm - settings.marginLeftMm - settings.marginRightMm);
    const charsPerLine = Math.max(30, Math.floor(usableW / 2.15));
    let totalHeightMm = (settings.showHeader ? 34 : 8) + 18 + (settings.showSignatureBlock ? 46 : 0);
    for (const line of lines) {
      if (!line.trim()) {
        totalHeightMm += 3;
      } else {
        const wrapped = Math.max(1, Math.ceil(line.length / charsPerLine));
        totalHeightMm += wrapped * 4.9 + (line.trim().startsWith('#') ? 3.5 : 0);
      }
    }
    return Math.max(1, Math.ceil(totalHeightMm / usableH));
  }, [bodyText, paperDims, settings]);

  const handleUploadLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
      onNotify('Format logo harus PNG, JPG, atau WEBP.', 'error');
      return;
    }
    if (file.size > 1024 * 1024) {
      onNotify('Ukuran file logo maksimal 1 MB agar PDF tetap ringan.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      onChangeSettings({
        ...settings,
        showLogo: true,
        customLogoDataUrl: String(reader.result || ''),
      });
      onNotify('Logo kop surat kustom berhasil dipasang.', 'sukses');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveDefault = () => {
    savePdfSettings(settings);
    onNotify('Pengaturan kop surat & tata letak disimpan sebagai default di peramban ini.', 'sukses');
  };

  const handleResetDefault = () => {
    resetSavedPdfSettings();
    onChangeSettings({
      ...DEFAULT_PDF_SETTINGS,
      academicYearLabel: settings.academicYearLabel,
      schoolContact: `Lentera Akademik 97 · Tahun Pelajaran ${settings.academicYearLabel}`,
    });
    onNotify('Kop surat dan margin dikembalikan ke standar SMP Negeri 97 Jakarta.', 'info');
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await generateProfessionalPdf({ title, subtitle, bodyText, tables, settings, fileName });
      onNotify('Dokumen PDF berhasil diunduh.', 'sukses');
    } catch {
      onNotify('Gagal membuat file PDF.', 'error');
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = async () => {
    setPrinting(true);
    try {
      if (previewMode === 'pdf' && pdfBlobUrl && iframeRef.current?.contentWindow) {
        iframeRef.current.contentWindow.focus();
        iframeRef.current.contentWindow.print();
        return;
      }
      const res = await generatePdfPreviewBlob({ title, subtitle, bodyText, tables, settings, fileName });
      const frame = hiddenPrintFrameRef.current;
      if (frame) {
        frame.src = res.blobUrl;
        frame.onload = () => {
          setTimeout(() => {
            try {
              frame.contentWindow?.focus();
              frame.contentWindow?.print();
            } catch {
              onNotify('Dialog cetak diblokir peramban. Silakan gunakan tombol Unduh PDF lalu cetak.', 'info');
            }
          }, 250);
        };
      }
    } catch {
      onNotify('Gagal menyiapkan pratinjau cetak.', 'error');
    } finally {
      setPrinting(false);
    }
  };

  // Konversi skala mm -> px untuk pratinjau kertas (basis ~2.6 px/mm * zoom)
  const pxPerMm = 2.5 * zoom;
  const sheetWidthPx = Math.round(paperDims.widthMm * pxPerMm);
  const sheetMinHeightPx = Math.round(paperDims.heightMm * pxPerMm);
  const padTop = Math.round(settings.marginTopMm * pxPerMm);
  const padRight = Math.round(settings.marginRightMm * pxPerMm);
  const padBottom = Math.round(settings.marginBottomMm * pxPerMm);
  const padLeft = Math.round(settings.marginLeftMm * pxPerMm);

  const parsedLines = useMemo(() => (bodyText || '').replace(/\r/g, '').split('\n'), [bodyText]);
  const ruleStyle = settings.headerRuleStyle || 'ganda';
  const headerLayout = settings.headerLayout || 'tengah';
  const sigDateStr = formatTanggalID(settings.signatureDate || getTodayISO());
  const displayPageCount = previewMode === 'pdf' ? pdfPageCount : estimatedPages;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Studio Cetak & Pratinjau PDF"
      subtitle={title || 'Atur kop surat sekolah, margin, dan pratinjau dokumen sebelum diunduh atau dicetak.'}
      size="2xl"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[68vh]">
        {/* Kolom Kiri: Panel Kontrol */}
        <div className="lg:col-span-5 flex flex-col gap-4 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 pb-4 lg:pb-0 lg:pr-5">
          {/* Tab Kontrol */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#0B172A] rounded-lg">
            {[
              { key: 'kop', label: 'Kop Surat' },
              { key: 'layout', label: 'Tata Letak' },
              { key: 'ttd', label: 'Tanda Tangan' },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setControlTab(t.key as ControlTab)}
                className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  controlTab === t.key
                    ? 'bg-white dark:bg-[#0B1F3A] text-[#0B1F3A] dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto space-y-4 pr-1 max-h-[52vh]">
            {controlTab === 'kop' && (
              <>
                <div className="flex flex-wrap gap-4 text-xs text-slate-700 dark:text-slate-300">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.showHeader}
                      onChange={(e) => onChangeSettings({ ...settings, showHeader: e.target.checked })}
                    />
                    Tampilkan Kop Surat
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.showLogo}
                      disabled={!settings.showHeader}
                      onChange={(e) => onChangeSettings({ ...settings, showLogo: e.target.checked })}
                    />
                    Tampilkan Logo
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settings.repeatHeaderOnAllPages)}
                      disabled={!settings.showHeader}
                      onChange={(e) =>
                        onChangeSettings({ ...settings, repeatHeaderOnAllPages: e.target.checked })
                      }
                    />
                    Ulang kop ringkas di halaman berikut
                  </label>
                </div>

                {settings.showHeader && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className={labelCls}>Gaya Perataan Kop</label>
                        <select
                          value={headerLayout}
                          onChange={(e) =>
                            onChangeSettings({
                              ...settings,
                              headerLayout: e.target.value as 'tengah' | 'kiri',
                            })
                          }
                          className={inputCls}
                        >
                          <option value="tengah">Tengah (Resmi Dinas)</option>
                          <option value="kiri">Kiri (Modern Ringkas)</option>
                        </select>
                      </div>
                      <div>
                        <label className={labelCls}>Gaya Garis Bawah Kop</label>
                        <select
                          value={ruleStyle}
                          onChange={(e) =>
                            onChangeSettings({
                              ...settings,
                              headerRuleStyle: e.target.value as 'ganda' | 'aksen_emas' | 'tunggal',
                            })
                          }
                          className={inputCls}
                        >
                          <option value="ganda">Garis Ganda Klasik</option>
                          <option value="aksen_emas">Biru Dongker + Emas</option>
                          <option value="tunggal">Garis Tunggal Rapi</option>
                        </select>
                      </div>
                    </div>

                    {/* Unggah / Ganti Logo Kop */}
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-[#0B172A]/70 flex items-center gap-3">
                      <img
                        src={logoPreviewSrc}
                        alt="Pratinjau Logo Kop"
                        className="w-11 h-11 object-contain bg-white rounded border border-slate-200 p-1 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-[#0B1F3A] dark:text-white">
                          {settings.customLogoDataUrl ? 'Logo kustom aktif' : 'Logo resmi SMP Negeri 97 Jakarta'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          PNG/JPG/WEBP maks. 1 MB.
                        </div>
                      </div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={handleUploadLogo}
                      />
                      <div className="flex flex-col gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0E1E36] text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
                        >
                          <ImagePlus className="w-3.5 h-3.5" />
                          Ganti
                        </button>
                        {settings.customLogoDataUrl && (
                          <button
                            type="button"
                            onClick={() => onChangeSettings({ ...settings, customLogoDataUrl: '' })}
                            className="text-[11px] text-slate-500 hover:text-red-600 cursor-pointer"
                          >
                            Logo bawaan
                          </button>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className={labelCls}>Baris Instansi Atas</label>
                      <input
                        value={settings.headerAgencyLine ?? ''}
                        onChange={(e) => onChangeSettings({ ...settings, headerAgencyLine: e.target.value })}
                        placeholder="PEMERINTAH PROVINSI DAERAH KHUSUS IBUKOTA JAKARTA"
                        className={inputCls}
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className={labelCls}>Sub-Instansi</label>
                        <input
                          value={settings.headerSubAgencyLine ?? ''}
                          onChange={(e) =>
                            onChangeSettings({ ...settings, headerSubAgencyLine: e.target.value })
                          }
                          placeholder="DINAS PENDIDIKAN"
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Nama Sekolah</label>
                        <input
                          value={settings.schoolName ?? ''}
                          onChange={(e) => onChangeSettings({ ...settings, schoolName: e.target.value })}
                          placeholder="SMP NEGERI 97 JAKARTA"
                          className={inputCls}
                        />
                      </div>
                    </div>
                    <div>
                      <label className={labelCls}>Identitas Unit Kerja</label>
                      <input
                        value={settings.unitIdentity}
                        onChange={(e) => onChangeSettings({ ...settings, unitIdentity: e.target.value })}
                        placeholder="Wakil Kepala Sekolah Bidang Akademik"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Alamat Sekolah</label>
                      <input
                        value={settings.schoolAddress ?? ''}
                        onChange={(e) => onChangeSettings({ ...settings, schoolAddress: e.target.value })}
                        placeholder="Masukkan alamat lengkap sekolah"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Telepon / Pos-el / Keterangan</label>
                      <input
                        value={settings.schoolContact ?? ''}
                        onChange={(e) => onChangeSettings({ ...settings, schoolContact: e.target.value })}
                        placeholder="Telp. ... · Pos-el: ... · Laman: ..."
                        className={inputCls}
                      />
                    </div>
                  </>
                )}
              </>
            )}

            {controlTab === 'layout' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Ukuran Kertas</label>
                    <select
                      value={settings.paperSize}
                      onChange={(e) =>
                        onChangeSettings({
                          ...settings,
                          paperSize: e.target.value as PdfExportSettings['paperSize'],
                        })
                      }
                      className={inputCls}
                    >
                      <option value="A4">A4 (210 × 297 mm)</option>
                      <option value="F4">F4 / Folio (215 × 330 mm)</option>
                      <option value="A3">A3 (297 × 420 mm)</option>
                      <option value="Letter">Letter (216 × 279 mm)</option>
                      <option value="Custom">Ukuran Khusus</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Orientasi</label>
                    <select
                      value={settings.orientation}
                      onChange={(e) =>
                        onChangeSettings({
                          ...settings,
                          orientation: e.target.value as PdfExportSettings['orientation'],
                        })
                      }
                      className={inputCls}
                    >
                      <option value="portrait">Vertikal (Portrait)</option>
                      <option value="landscape">Horizontal (Landscape)</option>
                    </select>
                  </div>
                </div>

                {settings.paperSize === 'Custom' && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={labelCls}>Lebar Kertas (mm)</label>
                      <input
                        type="number"
                        min={100}
                        max={600}
                        value={settings.customWidthMm}
                        onChange={(e) =>
                          onChangeSettings({ ...settings, customWidthMm: Number(e.target.value) })
                        }
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Tinggi Kertas (mm)</label>
                      <input
                        type="number"
                        min={100}
                        max={800}
                        value={settings.customHeightMm}
                        onChange={(e) =>
                          onChangeSettings({ ...settings, customHeightMm: Number(e.target.value) })
                        }
                        className={inputCls}
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className={labelCls}>Margin Halaman (mm)</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <span className="block text-[11px] text-slate-500 mb-1">Atas</span>
                      <input
                        type="number"
                        min={10}
                        max={50}
                        value={settings.marginTopMm}
                        onChange={(e) =>
                          onChangeSettings({ ...settings, marginTopMm: Number(e.target.value) })
                        }
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <span className="block text-[11px] text-slate-500 mb-1">Bawah</span>
                      <input
                        type="number"
                        min={12}
                        max={50}
                        value={settings.marginBottomMm}
                        onChange={(e) =>
                          onChangeSettings({ ...settings, marginBottomMm: Number(e.target.value) })
                        }
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <span className="block text-[11px] text-slate-500 mb-1">Kiri</span>
                      <input
                        type="number"
                        min={8}
                        max={50}
                        value={settings.marginLeftMm}
                        onChange={(e) =>
                          onChangeSettings({ ...settings, marginLeftMm: Number(e.target.value) })
                        }
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <span className="block text-[11px] text-slate-500 mb-1">Kanan</span>
                      <input
                        type="number"
                        min={8}
                        max={50}
                        value={settings.marginRightMm}
                        onChange={(e) =>
                          onChangeSettings({ ...settings, marginRightMm: Number(e.target.value) })
                        }
                        className={inputCls}
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.showFooter}
                      onChange={(e) => onChangeSettings({ ...settings, showFooter: e.target.checked })}
                    />
                    Tampilkan Footer & Nomor Halaman
                  </label>
                  {settings.showFooter && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className={labelCls}>Posisi Nomor Halaman</label>
                        <select
                          value={settings.pageNumberPosition}
                          onChange={(e) =>
                            onChangeSettings({
                              ...settings,
                              pageNumberPosition: e.target.value as PdfExportSettings['pageNumberPosition'],
                            })
                          }
                          className={inputCls}
                        >
                          <option value="kiri">Kiri Bawah</option>
                          <option value="tengah">Tengah Bawah</option>
                          <option value="kanan">Kanan Bawah</option>
                        </select>
                      </div>
                      <div>
                        <label className={labelCls}>Tahun Pelajaran di Footer</label>
                        <input
                          value={settings.academicYearLabel}
                          onChange={(e) =>
                            onChangeSettings({ ...settings, academicYearLabel: e.target.value })
                          }
                          className={inputCls}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            {controlTab === 'ttd' && (
              <>
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(settings.showSignatureBlock)}
                    onChange={(e) =>
                      onChangeSettings({ ...settings, showSignatureBlock: e.target.checked })
                    }
                  />
                  Sertakan blok tanda tangan di akhir dokumen
                </label>

                {settings.showSignatureBlock ? (
                  <div className="space-y-4">
                    <div>
                      <label className={labelCls}>Susunan Tanda Tangan</label>
                      <select
                        value={settings.signatureLayout || 'keduanya'}
                        onChange={(e) =>
                          onChangeSettings({
                            ...settings,
                            signatureLayout: e.target.value as 'keduanya' | 'kepsek_saja' | 'wakasek_saja',
                          })
                        }
                        className={inputCls}
                      >
                        <option value="keduanya">Keduanya (Wakasek Kurikulum &amp; Kepala Sekolah)</option>
                        <option value="kepsek_saja">Hanya Kepala SMP Negeri 97 Jakarta</option>
                        <option value="wakasek_saja">Hanya Wakasek Bidang Kurikulum</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className={labelCls}>Kota / Lokasi</label>
                        <input
                          value={settings.signatureLocation ?? 'Jakarta'}
                          onChange={(e) =>
                            onChangeSettings({ ...settings, signatureLocation: e.target.value })
                          }
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Tanggal Tanda Tangan</label>
                        <input
                          type="date"
                          value={settings.signatureDate || getTodayISO()}
                          onChange={(e) =>
                            onChangeSettings({ ...settings, signatureDate: e.target.value })
                          }
                          className={inputCls}
                        />
                      </div>
                    </div>

                    {(settings.signatureLayout || 'keduanya') !== 'wakasek_saja' && (
                      <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 space-y-2.5">
                        <div className="text-xs font-bold text-[#0B1F3A] dark:text-[#DFB54D]">
                          Kepala Sekolah (Sisi Kanan · dengan Stempel)
                        </div>
                        <div>
                          <label className={labelCls}>Jabatan</label>
                          <input
                            value={settings.principalTitle ?? 'Kepala SMP Negeri 97 Jakarta,'}
                            onChange={(e) =>
                              onChangeSettings({ ...settings, principalTitle: e.target.value })
                            }
                            placeholder="Kepala SMP Negeri 97 Jakarta,"
                            className={inputCls}
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className={labelCls}>Nama Lengkap</label>
                            <input
                              value={settings.principalName ?? ''}
                              onChange={(e) =>
                                onChangeSettings({ ...settings, principalName: e.target.value })
                              }
                              placeholder="AGUS SULAMTO, M.Pd"
                              className={inputCls}
                            />
                          </div>
                          <div>
                            <label className={labelCls}>NIP (opsional)</label>
                            <input
                              value={settings.principalNip ?? ''}
                              onChange={(e) =>
                                onChangeSettings({ ...settings, principalNip: e.target.value })
                              }
                              placeholder="NIP. 197208151998021001"
                              className={inputCls}
                            />
                          </div>
                        </div>
                        <SignaturePad
                          label="Tanda Tangan Digital Kepala Sekolah"
                          value={settings.principalSignatureDataUrl}
                          onChange={(dataUrl) =>
                            onChangeSettings({ ...settings, principalSignatureDataUrl: dataUrl })
                          }
                          onNotify={onNotify}
                        />
                      </div>
                    )}

                    {(settings.signatureLayout || 'keduanya') !== 'kepsek_saja' && (
                      <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 space-y-2.5">
                        <div className="text-xs font-bold text-[#0B1F3A] dark:text-[#DFB54D]">
                          Wakasek Bidang Kurikulum (Sisi Kiri)
                        </div>
                        <div>
                          <label className={labelCls}>Jabatan</label>
                          <input
                            value={settings.authorTitle ?? ''}
                            onChange={(e) =>
                              onChangeSettings({ ...settings, authorTitle: e.target.value })
                            }
                            placeholder="Wakil Kepala Sekolah Bidang Kurikulum,"
                            className={inputCls}
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className={labelCls}>Nama Lengkap</label>
                            <input
                              value={settings.authorName ?? ''}
                              onChange={(e) =>
                                onChangeSettings({ ...settings, authorName: e.target.value })
                              }
                              placeholder="Kosongkan untuk titik-titik"
                              className={inputCls}
                            />
                          </div>
                          <div>
                            <label className={labelCls}>NIP (opsional)</label>
                            <input
                              value={settings.authorNip ?? ''}
                              onChange={(e) =>
                                onChangeSettings({ ...settings, authorNip: e.target.value })
                              }
                              placeholder="NIP. ..."
                              className={inputCls}
                            />
                          </div>
                        </div>
                        <SignaturePad
                          label="Tanda Tangan Digital Wakasek Kurikulum"
                          value={settings.authorSignatureDataUrl}
                          onChange={(dataUrl) =>
                            onChangeSettings({ ...settings, authorSignatureDataUrl: dataUrl })
                          }
                          onNotify={onNotify}
                        />
                      </div>
                    )}

                    {/* Pratinjau Stempel Resmi Sekolah */}
                    <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 space-y-3">
                      <label className="flex items-center gap-2 text-xs font-bold text-[#0B1F3A] dark:text-[#DFB54D] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(settings.showStamp)}
                          onChange={(e) =>
                            onChangeSettings({ ...settings, showStamp: e.target.checked })
                          }
                        />
                        Tampilkan Pratinjau Stempel Resmi Sekolah
                      </label>

                      {settings.showStamp && (
                        <div className="space-y-3">
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                onChangeSettings({ ...settings, stampMode: 'otomatis' })
                              }
                              className={`py-1.5 text-xs font-semibold rounded border cursor-pointer ${
                                (settings.stampMode || 'otomatis') === 'otomatis'
                                  ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white dark:border-[#C99A2E] dark:bg-[#C99A2E] dark:text-[#061224]'
                                  : 'border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              Generator Otomatis
                            </button>
                            <button
                              type="button"
                              onClick={() => stampInputRef.current?.click()}
                              className={`py-1.5 text-xs font-semibold rounded border cursor-pointer ${
                                settings.stampMode === 'unggah'
                                  ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white dark:border-[#C99A2E] dark:bg-[#C99A2E] dark:text-[#061224]'
                                  : 'border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              Unggah PNG Stempel
                            </button>
                            <input
                              ref={stampInputRef}
                              type="file"
                              accept="image/png,image/webp"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                if (file.size > 700 * 1024) {
                                  onNotify('Ukuran PNG stempel maksimal 700 KB.', 'error');
                                  return;
                                }
                                const reader = new FileReader();
                                reader.onload = () => {
                                  onChangeSettings({
                                    ...settings,
                                    stampMode: 'unggah',
                                    stampCustomDataUrl: String(reader.result || ''),
                                  });
                                  onNotify('Gambar stempel berhasil dipasang.', 'sukses');
                                };
                                reader.readAsDataURL(file);
                                e.target.value = '';
                              }}
                            />
                          </div>

                          {(settings.stampMode || 'otomatis') === 'otomatis' && (
                            <div className="space-y-2">
                              <input
                                value={settings.stampTopText ?? 'PEMERINTAH PROVINSI DKI JAKARTA'}
                                onChange={(e) =>
                                  onChangeSettings({ ...settings, stampTopText: e.target.value })
                                }
                                placeholder="Teks lengkung atas"
                                className={inputCls}
                              />
                              <div className="grid grid-cols-2 gap-2">
                                <input
                                  value={settings.stampCenterText ?? 'SMPN 97'}
                                  onChange={(e) =>
                                    onChangeSettings({ ...settings, stampCenterText: e.target.value })
                                  }
                                  placeholder="Teks tengah"
                                  className={inputCls}
                                />
                                <input
                                  value={settings.stampBottomText ?? 'DINAS PENDIDIKAN'}
                                  onChange={(e) =>
                                    onChangeSettings({ ...settings, stampBottomText: e.target.value })
                                  }
                                  placeholder="Teks lengkung bawah"
                                  className={inputCls}
                                />
                              </div>
                            </div>
                          )}

                          <div className="grid grid-cols-1 gap-2.5">
                            <div>
                              <label className={labelCls}>Warna Tinta Stempel</label>
                              <select
                                value={settings.stampColor || '#2E2E8F'}
                                onChange={(e) =>
                                  onChangeSettings({ ...settings, stampColor: e.target.value })
                                }
                                className={inputCls}
                              >
                                <option value="#2E2E8F">Biru Keunguan Resmi DKI</option>
                                <option value="#1D3C6A">Biru Tua Dinas</option>
                                <option value="#1E40AF">Biru Stempel</option>
                                <option value="#5B21B6">Ungu Stempel</option>
                                <option value="#1E293B">Hitam</option>
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                            <label className="space-y-1">
                              <span>Transparansi: {Math.round((settings.stampOpacity ?? 0.72) * 100)}%</span>
                              <input
                                type="range"
                                min={0.25}
                                max={0.9}
                                step={0.05}
                                value={settings.stampOpacity ?? 0.72}
                                onChange={(e) =>
                                  onChangeSettings({ ...settings, stampOpacity: Number(e.target.value) })
                                }
                                className="w-full"
                              />
                            </label>
                            <label className="space-y-1">
                              <span>Ukuran: {settings.stampSizeMm ?? 38} mm</span>
                              <input
                                type="range"
                                min={26}
                                max={46}
                                step={2}
                                value={settings.stampSizeMm ?? 38}
                                onChange={(e) =>
                                  onChangeSettings({ ...settings, stampSizeMm: Number(e.target.value) })
                                }
                                className="w-full"
                              />
                            </label>
                          </div>

                          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                            Stempel ditempatkan otomatis di sisi kiri dan sedikit menimpa jabatan serta tanda tangan Kepala Sekolah. Untuk pengesahan hukum, unggah pindaian PNG stempel resmi yang berwenang.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Aktifkan opsi di atas untuk menambahkan kolom tanda tangan digital interaktif (goresan layar/unggahan) dan pratinjau stempel sekolah.
                  </p>
                )}
              </>
            )}
          </div>

          {/* Simpan / Reset Default Kop */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={handleResetDefault} className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer">
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Standar
            </button>
            <button type="button" onClick={handleSaveDefault} className={btnSecondaryCls}>
              <Save className="w-3.5 h-3.5" />
              Simpan Kop Default
            </button>
          </div>
        </div>

        {/* Kolom Kanan: Pratinjau Cetak Langsung */}
        <div className="lg:col-span-7 flex flex-col gap-3 min-w-0">
          {/* Toolbar Pratinjau */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-[#0B172A]">
              <button
                type="button"
                onClick={() => setPreviewMode('kertas')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  previewMode === 'kertas'
                    ? 'bg-white dark:bg-[#0B1F3A] text-[#0B1F3A] dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                Tampilan Kertas
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('pdf')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  previewMode === 'pdf'
                    ? 'bg-white dark:bg-[#0B1F3A] text-[#0B1F3A] dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                PDF Asli
              </button>
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span>
                {settings.paperSize} {settings.orientation === 'landscape' ? 'Landscape' : 'Portrait'} ·{' '}
                {Math.round(paperDims.widthMm)}×{Math.round(paperDims.heightMm)} mm ·{' '}
                {displayPageCount} hal
              </span>
              {previewMode === 'kertas' && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.1).toFixed(2))))}
                    aria-label="Perkecil pratinjau"
                    className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-10 text-center tabular-nums font-medium">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(1.25, Number((z + 0.1).toFixed(2))))}
                    aria-label="Perbesar pratinjau"
                    className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Kanvas Pratinjau */}
          <div className="flex-1 min-h-[420px] max-h-[56vh] overflow-auto rounded-xl bg-slate-200/80 dark:bg-[#07111F] p-5 flex justify-center items-start border border-slate-300/70 dark:border-slate-800">
            {previewMode === 'pdf' ? (
              generatingPreview || !pdfBlobUrl ? (
                <div className="flex flex-col items-center justify-center h-[380px] gap-2 text-slate-600 dark:text-slate-300 text-xs">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Menyusun pratinjau PDF vektor asli...
                </div>
              ) : (
                <iframe
                  ref={iframeRef}
                  src={pdfBlobUrl}
                  title="Pratinjau Dokumen PDF"
                  className="w-full h-[50vh] min-h-[390px] rounded-lg bg-white border border-slate-300"
                />
              )
            ) : (
              <div
                className="bg-white text-slate-900 shadow-xl relative flex flex-col shrink-0 transition-all"
                style={{
                  width: `${sheetWidthPx}px`,
                  minHeight: `${sheetMinHeightPx}px`,
                  paddingTop: `${padTop}px`,
                  paddingRight: `${padRight}px`,
                  paddingBottom: `${padBottom}px`,
                  paddingLeft: `${padLeft}px`,
                  fontSize: `${Math.max(8, 10 * pxPerMm * 0.37)}px`,
                }}
              >
                {/* Pratinjau Kop Surat */}
                {settings.showHeader && (
                  <div className="mb-4">
                    <div
                      className={
                        headerLayout === 'tengah'
                          ? 'relative flex items-center justify-center'
                          : 'flex items-center gap-3 text-left'
                      }
                      style={
                        headerLayout === 'tengah'
                          ? { minHeight: settings.showLogo ? `${Math.round(19.5 * pxPerMm)}px` : undefined }
                          : undefined
                      }
                    >
                      {settings.showLogo && (
                        <img
                          src={logoPreviewSrc}
                          alt="Logo Sekolah"
                          className={`object-contain shrink-0 ${
                            headerLayout === 'tengah' ? 'absolute left-0 top-1/2 -translate-y-1/2' : ''
                          }`}
                          style={{
                            width: `${Math.round((headerLayout === 'tengah' ? 19.5 : 18) * pxPerMm)}px`,
                            height: `${Math.round((headerLayout === 'tengah' ? 19.5 : 18) * pxPerMm)}px`,
                          }}
                        />
                      )}
                      <div
                        className={`w-full min-w-0 leading-tight ${
                          headerLayout === 'tengah' ? 'text-center' : 'flex-1 text-left'
                        }`}
                        style={
                          headerLayout === 'tengah' && settings.showLogo
                            ? {
                                paddingLeft: `${Math.round(21.5 * pxPerMm)}px`,
                                paddingRight: `${Math.round(21.5 * pxPerMm)}px`,
                              }
                            : undefined
                        }
                      >
                        {settings.headerAgencyLine && (
                          <div
                            className="text-slate-800 uppercase tracking-wide"
                            style={{ fontSize: '0.78em' }}
                          >
                            {settings.headerAgencyLine}
                          </div>
                        )}
                        {settings.headerSubAgencyLine && (
                          <div
                            className="font-bold text-slate-900 uppercase"
                            style={{ fontSize: '0.88em' }}
                          >
                            {settings.headerSubAgencyLine}
                          </div>
                        )}
                        <div
                          className="font-bold text-[#0B1F3A] uppercase mt-0.5"
                          style={{ fontSize: '1.22em' }}
                        >
                          {settings.schoolName || 'SMP NEGERI 97 JAKARTA'}
                        </div>
                        {settings.unitIdentity && (
                          <div className="font-semibold text-slate-700" style={{ fontSize: '0.85em' }}>
                            {settings.unitIdentity}
                          </div>
                        )}
                        {settings.schoolAddress && (
                          <div className="text-slate-600 mt-0.5" style={{ fontSize: '0.73em' }}>
                            {settings.schoolAddress}
                          </div>
                        )}
                        {settings.schoolContact && (
                          <div className="italic text-slate-500" style={{ fontSize: '0.71em' }}>
                            {settings.schoolContact}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Garis Pemisah Kop */}
                    <div className="mt-2">
                      {ruleStyle === 'tunggal' ? (
                        <div className="h-[1.5px] bg-[#0B1F3A]" />
                      ) : ruleStyle === 'aksen_emas' ? (
                        <div className="space-y-[2px]">
                          <div className="h-[2.5px] bg-[#0B1F3A]" />
                          <div className="h-[1px] bg-[#C99A2E]" />
                        </div>
                      ) : (
                        <div className="space-y-[2px]">
                          <div className="h-[2.5px] bg-slate-900" />
                          <div className="h-[0.75px] bg-slate-900" />
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Judul & Subjudul */}
                <div className="mb-3">
                  <div className="font-bold text-slate-900 leading-snug" style={{ fontSize: '1.2em' }}>
                    {title || 'Judul Dokumen Akademik'}
                  </div>
                  {subtitle && (
                    <div className="text-slate-600 mt-0.5" style={{ fontSize: '0.86em' }}>
                      {subtitle}
                    </div>
                  )}
                </div>

                {/* Isi Dokumen */}
                <div className="flex-1 space-y-1.5 leading-relaxed text-slate-800 whitespace-pre-wrap">
                  {parsedLines.length === 0 || (parsedLines.length === 1 && !parsedLines[0].trim()) ? (
                    <p className="italic text-slate-400">
                      Isi dokumen akan tampil di sini sesuai naskah yang Anda susun.
                    </p>
                  ) : (
                    parsedLines.map((line, i) => {
                      const trimmed = line.trim();
                      if (!trimmed) return <div key={i} className="h-2" />;
                      if (trimmed.startsWith('# ') || trimmed.startsWith('## ')) {
                        return (
                          <div
                            key={i}
                            className="font-bold text-[#0B1F3A] pt-1.5"
                            style={{ fontSize: '1.05em' }}
                          >
                            {trimmed.replace(/^#+\s*/, '')}
                          </div>
                        );
                      }
                      if (trimmed.startsWith('- ') || trimmed.startsWith('• ')) {
                        return (
                          <div key={i} className="flex gap-1.5 pl-1">
                            <span>•</span>
                            <span className="flex-1">{trimmed.slice(2).trim()}</span>
                          </div>
                        );
                      }
                      return <div key={i}>{line}</div>;
                    })
                  )}
                </div>

                {/* Blok Tanda Tangan + Stempel Menimpa Sisi Kiri TTD Kepala Sekolah */}
                {settings.showSignatureBlock && (() => {
                  const sigLayout = settings.signatureLayout || 'keduanya';
                  const showPrincipal = sigLayout === 'keduanya' || sigLayout === 'kepsek_saja';
                  const showWakasek = sigLayout === 'keduanya' || sigLayout === 'wakasek_saja';
                  const stampPx = Math.round((settings.stampSizeMm || 38) * pxPerMm);
                  return (
                    <div className="mt-6 pt-2 text-[0.9em] relative">
                      <div className="grid grid-cols-2 gap-6">
                        <div />
                        <div>
                          {settings.signatureLocation || 'Jakarta'}, {sigDateStr}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-6 mt-0.5">
                        {/* Kolom Kiri: Wakasek (jika keduanya) */}
                        <div className="relative">
                          {sigLayout === 'keduanya' && showWakasek && (
                            <>
                              <div>Mengetahui / Penyusun,</div>
                              <div className="font-semibold text-slate-900">
                                {settings.authorTitle || 'Wakil Kepala Sekolah Bidang Kurikulum,'}
                              </div>
                              <div
                                className="relative flex items-center"
                                style={{ height: `${Math.round(19 * pxPerMm)}px` }}
                              >
                                {settings.authorSignatureDataUrl && (
                                  <img
                                    src={settings.authorSignatureDataUrl}
                                    alt="Tanda tangan Wakasek Kurikulum"
                                    className="relative object-contain max-h-full max-w-[85%]"
                                  />
                                )}
                              </div>
                              <div
                                className={`font-semibold text-slate-900 relative ${
                                  settings.authorName?.trim() ? 'underline underline-offset-2' : ''
                                }`}
                              >
                                {settings.authorName?.trim() || '( ................................ )'}
                              </div>
                              {settings.authorNip?.trim() && (
                                <div className="text-slate-700 text-[0.88em] relative">
                                  {settings.authorNip}
                                </div>
                              )}
                            </>
                          )}
                        </div>

                        {/* Kolom Kanan: Kepala Sekolah (default / keduanya) atau Wakasek (wakasek_saja) */}
                        <div className="relative">
                          {showPrincipal ? (
                            <div className="relative">
                              {settings.showStamp && stampPreviewSrc && (
                                <img
                                  src={stampPreviewSrc}
                                  alt="Pratinjau Stempel Sekolah"
                                  className="pointer-events-none absolute object-contain z-0"
                                  style={{
                                    width: `${stampPx}px`,
                                    height: `${stampPx}px`,
                                    left: `-${Math.round(stampPx * 0.44)}px`,
                                    top: `${Math.round(1 * pxPerMm)}px`,
                                    opacity: settings.stampMode === 'unggah' ? (settings.stampOpacity ?? 0.72) : 1,
                                  }}
                                />
                              )}
                              <div className="relative z-10">
                                <div>{sigLayout === 'keduanya' ? 'Mengetahui,' : '\u00A0'}</div>
                                <div className="font-semibold text-slate-900">
                                  {settings.principalTitle || 'Kepala SMP Negeri 97 Jakarta,'}
                                </div>
                                <div
                                  className="relative flex items-center"
                                  style={{ height: `${Math.round(19 * pxPerMm)}px` }}
                                >
                                  {settings.principalSignatureDataUrl && (
                                    <img
                                      src={settings.principalSignatureDataUrl}
                                      alt="Tanda tangan Kepala Sekolah"
                                      className="relative object-contain max-h-full max-w-[85%]"
                                    />
                                  )}
                                </div>
                                <div className="font-bold text-slate-900 underline underline-offset-2">
                                  {settings.principalName?.trim() || 'AGUS SULAMTO, M.Pd'}
                                </div>
                                {settings.principalNip?.trim() && (
                                  <div className="text-slate-700 text-[0.88em]">
                                    {settings.principalNip}
                                  </div>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div>
                              <div>Yang membuat,</div>
                              <div className="font-semibold text-slate-900">
                                {settings.authorTitle || 'Wakil Kepala Sekolah Bidang Kurikulum,'}
                              </div>
                              <div
                                className="relative flex items-center"
                                style={{ height: `${Math.round(19 * pxPerMm)}px` }}
                              >
                                {settings.authorSignatureDataUrl && (
                                  <img
                                    src={settings.authorSignatureDataUrl}
                                    alt="Tanda tangan Wakasek Kurikulum"
                                    className="relative object-contain max-h-full max-w-[85%]"
                                  />
                                )}
                              </div>
                              <div
                                className={`font-semibold text-slate-900 ${
                                  settings.authorName?.trim() ? 'underline underline-offset-2' : ''
                                }`}
                              >
                                {settings.authorName?.trim() || '( ................................ )'}
                              </div>
                              {settings.authorNip?.trim() && (
                                <div className="text-slate-700 text-[0.88em]">
                                  {settings.authorNip}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Pratinjau Footer */}
                {settings.showFooter && (
                  <div
                    className="mt-6 pt-1.5 border-t border-slate-300 text-slate-500 flex items-center justify-between gap-2"
                    style={{ fontSize: '0.68em' }}
                  >
                    {settings.pageNumberPosition === 'kiri' ? (
                      <>
                        <span>Halaman 1 dari {estimatedPages}</span>
                        <span className="truncate">
                          {(title || 'Dokumen').slice(0, 32)} · {settings.schoolName || 'SMP Negeri 97 Jakarta'} · TP {settings.academicYearLabel}
                        </span>
                      </>
                    ) : settings.pageNumberPosition === 'tengah' ? (
                      <>
                        <span className="truncate">{(title || 'Dokumen').slice(0, 26)}</span>
                        <span>Halaman 1 dari {estimatedPages}</span>
                        <span>Dibuat: {formatTanggalID(new Date())}</span>
                      </>
                    ) : (
                      <>
                        <span className="truncate">
                          {(title || 'Dokumen').slice(0, 32)} · {settings.schoolName || 'SMP Negeri 97 Jakarta'} · TP {settings.academicYearLabel}
                        </span>
                        <span className="shrink-0">Halaman 1 dari {estimatedPages}</span>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Aksi Cetak & Unduh */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={onClose} className={btnSecondaryCls}>
              Tutup
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrint}
                disabled={printing}
                className={btnPrimaryCls}
              >
                {printing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
                Cetak
              </button>
              <button
                type="button"
                onClick={handleDownload}
                disabled={downloading}
                className={btnGoldCls}
              >
                {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                Unduh PDF
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Hidden iframe untuk mencetak langsung tanpa window.open */}
      <iframe ref={hiddenPrintFrameRef} title="Bingkai Cetak PDF" className="hidden" />
    </Modal>
  );
}
