import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Download,
  ExternalLink,
  FileSignature,
  FileSpreadsheet,
  History,
  Link2,
  Loader2,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { db, generateDocId } from '../../lib/firebase';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import {
  formatTanggalID,
  getTodayISO,
  SCHOOL_LOGO_URL,
} from '../../lib/format';
import {
  decodeBase64ToArrayBuffer,
  ParsedRaporWorkbook,
  parseRaporExcelFile,
  parseRaporWorkbookFromBuffer,
} from '../../lib/raporPendidikanParser';
import { exportRaporPendidikanPdf } from '../../lib/raporPendidikanPdf';
import { loadSavedPdfSettings } from '../../lib/pdfGenerator';
import { generateSchoolStampDataUrl } from '../../lib/stampGenerator';
import {
  PdfExportSettings,
  RaporAnalysisDocument,
  RaporPendidikanRecord,
  RaporRawIndicator,
} from '../../types/academic';
import { PdfStudioModal } from '../../components/PdfStudioModal';
import {
  btnGoldCls,
  btnPrimaryCls,
  btnSecondaryCls,
  ConfirmDialog,
  EmptyState,
  inputCls,
  labelCls,
  PageHeader,
} from '../../components/ui/Primitives';

type ActiveTab = 'baru' | 'laporan' | 'riwayat';

function statusBadgeStyle(status: string): { label: string; cls: string } {
  const s = (status || '').toLowerCase();
  if (s.includes('baik')) {
    return {
      label: '[BAIK]',
      cls: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
    };
  }
  if (s.includes('sedang')) {
    return {
      label: '[SEDANG]',
      cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
    };
  }
  if (s.includes('kurang')) {
    return {
      label: '[KURANG]',
      cls: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
    };
  }
  return {
    label: '[DATA BELUM TERSEDIA]',
    cls: 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  };
}

function trendDisplay(trendLabel: string, delta: string): { text: string; cls: string } {
  const t = (trendLabel || '').toLowerCase();
  if (t.includes('naik') || (delta && delta.startsWith('+'))) {
    return {
      text: `[▲ Naik ${delta && delta !== '-' ? delta : ''}]`.trim(),
      cls: 'text-emerald-700 dark:text-emerald-400 font-semibold',
    };
  }
  if (t.includes('turun') || (delta && delta.startsWith('-'))) {
    return {
      text: `[▼ Turun ${delta && delta !== '-' ? delta : ''}]`.trim(),
      cls: 'text-rose-700 dark:text-rose-400 font-semibold',
    };
  }
  return { text: delta && delta !== '-' ? delta : '-', cls: 'text-slate-500 dark:text-slate-400' };
}

function formatRupiah(val: number): string {
  return `Rp ${Math.max(0, Math.round(Number(val) || 0)).toLocaleString('id-ID')}`;
}

export function RaporPendidikanView() {
  const { profile, canEdit, isOwner, isAdmin, activeYear, showToast, logActivity } = useWorkspace();
  const fileRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<ActiveTab>('baru');
  const [driveUrl, setDriveUrl] = useState('');
  const [fetchingDrive, setFetchingDrive] = useState(false);
  const [parsed, setParsed] = useState<ParsedRaporWorkbook | null>(null);
  const [committeeChairName, setCommitteeChairName] = useState('');
  const [budgetCeilingInput, setBudgetCeilingInput] = useState('');
  const [analyzing, setAnalyzing] = useState(false);

  const [analysis, setAnalysis] = useState<RaporAnalysisDocument | null>(null);
  const [rawIndicators, setRawIndicators] = useState<RaporRawIndicator[]>([]);
  const [activeSourceName, setActiveSourceName] = useState('');
  const [activeSourceUrl, setActiveSourceUrl] = useState('');
  const [activeSourceType, setActiveSourceType] = useState<'excel' | 'gdrive'>('excel');
  const [activeDocId, setActiveDocId] = useState<string | null>(null);

  const [pdfOrientation, setPdfOrientation] = useState<'landscape' | 'portrait'>('landscape');
  const [exportingPdf, setExportingPdf] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pdfStudioOpen, setPdfStudioOpen] = useState(false);
  const [pdfSettings, setPdfSettings] = useState<PdfExportSettings>(() =>
    loadSavedPdfSettings(activeYear?.label || '2026/2027')
  );

  const [history, setHistory] = useState<RaporPendidikanRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<RaporPendidikanRecord | null>(null);

  const stampPreviewSrc = useMemo(() => {
    if (pdfSettings.showStamp === false) return '';
    return generateSchoolStampDataUrl(pdfSettings);
  }, [pdfSettings]);

  const loadHistory = async () => {
    setLoadingHistory(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'rapor_pendidikan'), orderBy('updatedAt', 'desc'), limit(25))
      );
      setHistory(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RaporPendidikanRecord, 'id'>) })));
    } catch {
      setHistory([]);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const wb = await parseRaporExcelFile(file);
      if (wb.indicators.length === 0) {
        showToast(
          'Tidak ditemukan kode indikator Rapor Pendidikan (mis. A.1, D.1, E.6). Pastikan Anda mengunggah file unduhan Rapor Pendidikan.',
          'error'
        );
        return;
      }
      setParsed(wb);
      setActiveDocId(null);
      showToast(
        `Berhasil membaca ${wb.indicators.length} indikator dari "${file.name}" (Tahun ${wb.reportYear}).`,
        'sukses'
      );
    } catch {
      showToast('Gagal membaca file Excel. Gunakan format .xlsx, .xls, atau .csv.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleFetchDrive = async () => {
    if (!driveUrl.trim()) {
      showToast('Tempelkan tautan Google Drive atau Google Sheets terlebih dahulu.', 'error');
      return;
    }
    setFetchingDrive(true);
    try {
      const res = await fetch('/api/media/fetch-gdrive-xlsx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: driveUrl.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data?.error || 'Tidak dapat mengunduh file dari Google Drive.', 'error');
        return;
      }
      const buf = decodeBase64ToArrayBuffer(data.base64);
      const wb = parseRaporWorkbookFromBuffer(buf, data.fileName, 'gdrive', data.sourceUrl);
      if (wb.indicators.length === 0) {
        showToast('File dari Google Drive berhasil diambil, namun kode indikator Rapor Pendidikan tidak ditemukan.', 'error');
        return;
      }
      setParsed(wb);
      setActiveDocId(null);
      showToast(
        `Berhasil memuat ${wb.indicators.length} indikator dari Google Drive (Tahun ${wb.reportYear}).`,
        'sukses'
      );
    } catch {
      showToast('Gagal menghubungi layanan Google Drive. Anda dapat mengunggah file Excel langsung.', 'error');
    } finally {
      setFetchingDrive(false);
    }
  };

  const handleRunAnalysis = async () => {
    if (!parsed) return;
    setAnalyzing(true);
    try {
      const budgetCeiling = Math.max(0, Number(budgetCeilingInput.replace(/[^0-9]/g, '')) || 0);
      const res = await fetch('/api/ai/rapor-pendidikan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolName: parsed.schoolName,
          level: parsed.level,
          reportYear: parsed.reportYear,
          targetYear: parsed.targetYear,
          updatedDate: parsed.updatedDate,
          sourceFileName: parsed.sourceFileName,
          sourceUrl: parsed.sourceUrl || '',
          budgetCeiling,
          indicators: parsed.indicators,
          anomalies: parsed.anomalies,
          priorityRecommendations: parsed.priorityRecommendations,
          allRecommendations: parsed.allRecommendations,
          rawOverview: parsed.rawOverview,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.analysis) {
        showToast(data?.error || 'Analisis Rapor Pendidikan gagal disusun.', 'error');
        return;
      }

      setAnalysis(data.analysis as RaporAnalysisDocument);
      setRawIndicators(parsed.indicators);
      setActiveSourceName(parsed.sourceFileName);
      setActiveSourceUrl(parsed.sourceUrl || '');
      setActiveSourceType(parsed.sourceType);
      setActiveDocId(null);
      setTab('laporan');
      showToast('Dokumen Analisis Rapor Pendidikan & Rancangan Program N+1 siap ditinjau.', 'sukses');
    } catch {
      showToast('Terjadi kendala saat menyusun analisis. Silakan coba kembali.', 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveHistory = async () => {
    if (!analysis || !profile || !canEdit) return;
    setSaving(true);
    try {
      const docId = activeDocId || generateDocId('rapor');
      const analysisJson = JSON.stringify(analysis);
      const rawIndicatorsJson = JSON.stringify(rawIndicators.slice(0, 260));
      const budgetCeiling = Math.max(0, Number(budgetCeilingInput.replace(/[^0-9]/g, '')) || 0);

      const payload: Record<string, unknown> = {
        title: `Analisis Rapor Pendidikan ${analysis.metadata.reportYear} — ${analysis.metadata.schoolName}`,
        schoolName: analysis.metadata.schoolName.slice(0, 160),
        level: (analysis.metadata.level || 'SMP').slice(0, 30),
        reportYear: Number(analysis.metadata.reportYear) || 2025,
        targetYear: Number(analysis.metadata.targetYear) || 2026,
        sourceFileName: (activeSourceName || 'rapor-pendidikan.xlsx').slice(0, 250),
        sourceUrl: activeSourceUrl.slice(0, 1000),
        sourceType: activeSourceType,
        committeeChairName: committeeChairName.trim().slice(0, 140),
        budgetCeiling,
        analysisJson,
        rawIndicatorsJson,
        rawCount: Math.min(500, rawIndicators.length),
        ownerId: profile.uid,
        createdByName: profile.displayName || 'Tim Akademik',
        updatedAt: serverTimestamp(),
      };
      if (!activeDocId) {
        payload.createdAt = serverTimestamp();
      } else {
        const existing = history.find((h) => h.id === activeDocId);
        payload.ownerId = existing?.ownerId || profile.uid;
        payload.createdAt = existing?.createdAt || serverTimestamp();
      }

      await setDoc(doc(db, 'rapor_pendidikan', docId), payload);
      setActiveDocId(docId);
      await logActivity(activeDocId ? 'Memperbarui' : 'Menyimpan', 'Analisis Rapor Pendidikan', String(payload.title));
      showToast('Dokumen analisis tersimpan ke riwayat.', 'sukses');
      await loadHistory();
    } catch {
      showToast('Gagal menyimpan dokumen analisis ke riwayat.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleOpenSaved = (rec: RaporPendidikanRecord) => {
    try {
      const a = JSON.parse(rec.analysisJson) as RaporAnalysisDocument;
      const r = JSON.parse(rec.rawIndicatorsJson) as RaporRawIndicator[];
      setAnalysis(a);
      setRawIndicators(r);
      setActiveSourceName(rec.sourceFileName);
      setActiveSourceUrl(rec.sourceUrl || '');
      setActiveSourceType(rec.sourceType);
      setCommitteeChairName(rec.committeeChairName || '');
      setBudgetCeilingInput(rec.budgetCeiling ? String(rec.budgetCeiling) : '');
      setActiveDocId(rec.id);
      setTab('laporan');
    } catch {
      showToast('Data riwayat tidak dapat dibaca.', 'error');
    }
  };

  const handleDeleteSaved = async () => {
    if (!deleteTarget) return;
    try {
      await deleteDoc(doc(db, 'rapor_pendidikan', deleteTarget.id));
      if (activeDocId === deleteTarget.id) setActiveDocId(null);
      setHistory((prev) => prev.filter((x) => x.id !== deleteTarget.id));
      showToast('Riwayat analisis berhasil dihapus.', 'sukses');
    } catch {
      showToast('Gagal menghapus riwayat analisis.', 'error');
    } finally {
      setDeleteTarget(null);
    }
  };

  const handleExportPdf = async () => {
    if (!analysis) return;
    setExportingPdf(true);
    try {
      await exportRaporPendidikanPdf({
        analysis,
        rawIndicators,
        sourceFileName: activeSourceName || 'Dokumen Rapor Pendidikan',
        sourceUrl: activeSourceUrl || undefined,
        committeeChairName,
        orientation: pdfOrientation,
        pdfSettings,
      });
      showToast('PDF Dokumen Analisis Rapor Pendidikan (7 Bagian) berhasil diunduh.', 'sukses');
    } catch {
      showToast('Gagal mengekspor PDF Analisis Rapor Pendidikan.', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const chartData = useMemo(() => {
    if (!analysis?.irbMatrix) return [];
    return analysis.irbMatrix
      .map((row) => {
        const n = Number(String(row.scoreN || '').replace(/%/g, '').replace(',', '.'));
        const p = Number(String(row.scorePrev || '').replace(/%/g, '').replace(',', '.'));
        if (!Number.isFinite(n)) return null;
        return {
          code: row.code,
          name: row.indicator,
          tahunLalu: Number.isFinite(p) ? p : null,
          tahunIni: n,
        };
      })
      .filter((x): x is { code: string; name: string; tahunLalu: number | null; tahunIni: number } => x !== null)
      .slice(0, 10);
  }, [analysis]);

  const totalArkasBudget = useMemo(() => {
    if (!analysis) return 0;
    return (
      analysis.totalEstimatedBudget ||
      (analysis.arkasRows || []).reduce((acc, r) => acc + (Number(r.estimatedTotal) || 0), 0)
    );
  }, [analysis]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analisis Rapor Pendidikan & PBD"
        subtitle="Unggah Rapor Pendidikan (Excel atau Google Drive) untuk menyusun laporan analisis 7 bagian, Siklus IRB, RKJP, dan Rancangan ARKAS siap cetak PDF."
        actions={
          <div className="inline-flex p-1 rounded-lg bg-slate-200/80 dark:bg-slate-800 gap-1">
            {[
              { key: 'baru', label: 'Analisis Baru', icon: Upload },
              { key: 'laporan', label: 'Dokumen 7 Bagian', icon: FileSpreadsheet, disabled: !analysis },
              { key: 'riwayat', label: `Riwayat (${history.length})`, icon: History },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  disabled={item.disabled}
                  onClick={() => setTab(item.key as ActiveTab)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    tab === item.key
                      ? 'bg-white dark:bg-[#0B1F3A] text-[#0B1F3A] dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
        }
      />

      {/* ─── TAB 1: ANALISIS BARU ─────────────────────────────────────────── */}
      {tab === 'baru' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Upload Excel */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] p-6 flex flex-col gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#F3F6FA] dark:bg-slate-800 text-[#0B1F3A] dark:text-[#DFB54D] flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                    Unggah File Excel Rapor Pendidikan
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    Gunakan file .xlsx hasil unduhan platform Rapor Pendidikan Kemendikdasmen (termasuk lembar Rekomendasi Prioritas &amp; Keseluruhan).
                  </p>
                </div>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleUploadFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-full py-7 px-4 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#C99A2E] text-center transition-colors cursor-pointer bg-slate-50/70 dark:bg-[#0B172A]/50"
              >
                <Upload className="w-6 h-6 text-[#C99A2E] mx-auto mb-2" />
                <div className="text-sm font-semibold text-[#0B1F3A] dark:text-white">
                  {parsed && parsed.sourceType === 'excel'
                    ? parsed.sourceFileName
                    : 'Pilih File Rapor Pendidikan (.xlsx / .xls / .csv)'}
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  Diproses langsung di peramban — angka sumber dikutip apa adanya
                </div>
              </button>
            </div>

            {/* Google Drive / Sheets */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] p-6 flex flex-col gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#F3F6FA] dark:bg-slate-800 text-[#0B1F3A] dark:text-[#DFB54D] flex items-center justify-center shrink-0">
                  <Link2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                    Lampirkan dari Google Drive / Sheets
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    Pastikan izin berbagi disetel ke <em>&ldquo;Siapa saja yang memiliki link&rdquo;</em> agar sistem dapat membaca file spreadsheet secara otomatis.
                  </p>
                </div>
              </div>
              <div className="space-y-3 mt-auto">
                <div>
                  <label className={labelCls}>Tautan Google Drive / Google Sheets</label>
                  <input
                    value={driveUrl}
                    onChange={(e) => setDriveUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/... atau docs.google.com/spreadsheets/..."
                    className={inputCls}
                  />
                </div>
                <button
                  type="button"
                  onClick={handleFetchDrive}
                  disabled={fetchingDrive}
                  className={btnSecondaryCls}
                >
                  {fetchingDrive ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
                  Ambil &amp; Baca File Drive
                </button>
              </div>
            </div>
          </div>

          {/* Deterministic Preview + Metadata Controls */}
          {parsed && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] p-6 space-y-5">
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <div className="text-xs font-semibold text-[#8F6814] dark:text-[#DFB54D]">
                    Pratinjau Ekstraksi Dokumen Sumber
                  </div>
                  <h3 className="text-lg font-bold text-[#0B1F3A] dark:text-white mt-0.5">
                    {parsed.schoolName} · Rapor Pendidikan {parsed.reportYear} → Program {parsed.targetYear}
                  </h3>
                  <div className="text-xs text-slate-500 mt-1">
                    Sumber: {parsed.sourceFileName} · {parsed.indicators.length} indikator ·{' '}
                    {parsed.priorityRecommendations.length} rekomendasi prioritas ·{' '}
                    {parsed.allRecommendations.length} rekomendasi keseluruhan
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleRunAnalysis}
                  disabled={analyzing}
                  className={btnGoldCls}
                >
                  {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  {analyzing ? 'Menyusun Laporan 7 Bagian...' : 'Susun Analisis & Program N+1'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className={labelCls}>Nama Satuan Pendidikan</label>
                  <input
                    value={parsed.schoolName}
                    onChange={(e) => setParsed({ ...parsed, schoolName: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Tahun Data (N) → Program (N+1)</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      value={parsed.reportYear}
                      onChange={(e) => {
                        const y = Number(e.target.value) || 2025;
                        setParsed({ ...parsed, reportYear: y, targetYear: y + 1 });
                      }}
                      className={inputCls}
                    />
                    <input
                      type="number"
                      value={parsed.targetYear}
                      onChange={(e) => setParsed({ ...parsed, targetYear: Number(e.target.value) || parsed.reportYear + 1 })}
                      className={inputCls}
                    />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Ketua Komite Sekolah (Pengesahan)</label>
                  <input
                    value={committeeChairName}
                    onChange={(e) => setCommitteeChairName(e.target.value)}
                    placeholder="Opsional (kosongkan untuk garis titik)"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Pagu BOSP Reguler (Rp, Opsional)</label>
                  <input
                    value={budgetCeilingInput}
                    onChange={(e) => setBudgetCeilingInput(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="Kosong = Simulasi Estimasi"
                    className={inputCls}
                  />
                </div>
              </div>

              {parsed.anomalies.length > 0 && (
                <div className="rounded-lg border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-300">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    Anomali &amp; Temuan Awal Terdeteksi ({parsed.anomalies.length})
                  </div>
                  <ul className="text-xs text-amber-800 dark:text-amber-200 space-y-1 pl-5 list-disc">
                    {parsed.anomalies.slice(0, 6).map((a, idx) => (
                      <li key={idx}>{a}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ─── TAB 2: DOKUMEN LAPORAN 7 BAGIAN RESMI ─────────────────────────── */}
      {tab === 'laporan' && analysis && (
        <div className="space-y-5">
          {/* Action Toolbar */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="text-slate-500 dark:text-slate-400 font-medium">Orientasi PDF:</label>
              <select
                value={pdfOrientation}
                onChange={(e) => setPdfOrientation(e.target.value as 'landscape' | 'portrait')}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B172A] text-xs font-medium"
              >
                <option value="landscape">A4 Landscape (Direkomendasikan)</option>
                <option value="portrait">A4 Portrait</option>
              </select>
              <input
                value={committeeChairName}
                onChange={(e) => setCommitteeChairName(e.target.value)}
                placeholder="Nama Ketua Komite Sekolah"
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B172A] text-xs w-52"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setPdfStudioOpen(true)} className={btnSecondaryCls}>
                <FileSignature className="w-4 h-4" />
                Kop, TTD &amp; Stempel
              </button>
              {canEdit && (
                <button type="button" onClick={handleSaveHistory} disabled={saving} className={btnPrimaryCls}>
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  {activeDocId ? 'Perbarui Riwayat' : 'Simpan Riwayat'}
                </button>
              )}
              <button type="button" onClick={handleExportPdf} disabled={exportingPdf} className={btnGoldCls}>
                {exportingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                Unduh PDF 7 Bagian
              </button>
            </div>
          </div>

          {/* Paper-style Official Report */}
          <article className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-10 space-y-8 text-slate-900 dark:text-slate-100">
            {/* Kop Surat Resmi (Logo Kiri, Teks Rata Tengah) */}
            <header className="border-b-2 border-slate-900 dark:border-slate-300 pb-3">
              <div className="relative flex items-center justify-center min-h-[72px]">
                {pdfSettings.showLogo && (
                  <img
                    src={pdfSettings.customLogoDataUrl?.trim() || SCHOOL_LOGO_URL}
                    alt="Logo Sekolah"
                    className="hidden sm:block absolute left-0 top-1/2 -translate-y-1/2 w-16 h-16 object-contain"
                  />
                )}
                <div className="w-full text-center px-0 sm:px-20 leading-tight">
                  <div className="text-[11px] uppercase tracking-wide text-slate-700 dark:text-slate-300">
                    {pdfSettings.headerAgencyLine || 'PEMERINTAH PROVINSI DAERAH KHUSUS IBUKOTA JAKARTA'}
                  </div>
                  <div className="text-xs font-bold uppercase text-slate-900 dark:text-white">
                    {pdfSettings.headerSubAgencyLine || 'DINAS PENDIDIKAN'}
                  </div>
                  <div className="text-lg font-bold uppercase text-[#0B1F3A] dark:text-[#DFB54D] mt-0.5">
                    {analysis.metadata.schoolName}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                    {pdfSettings.schoolAddress || 'Jl. Galur Sari Raya, Utan Kayu Selatan, Kec. Matraman, Jakarta Timur 13120'}
                  </div>
                </div>
              </div>
              <div className="mt-1 h-[1px] bg-slate-900 dark:bg-slate-400" />
            </header>

            {/* BAGIAN 1 */}
            <section className="space-y-4">
              <h1 className="text-center text-base sm:text-lg font-bold text-[#0B1F3A] dark:text-white leading-snug">
                LAPORAN ANALISIS RAPOR PENDIDIKAN TAHUN {analysis.metadata.reportYear} &amp; RANCANGAN PROGRAM AKADEMIK TAHUN {analysis.metadata.targetYear}
              </h1>

              <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-[#DFB54D] border-b border-slate-200 dark:border-slate-700 pb-1.5">
                BAGIAN 1: HEADER &amp; IDENTITAS SATUAN PENDIDIKAN
              </h2>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse border border-slate-300 dark:border-slate-700">
                  <tbody>
                    <tr className="border-b border-slate-200 dark:border-slate-700">
                      <td className="p-2.5 font-semibold bg-slate-50 dark:bg-slate-800/60 w-44">Nama Satuan Pendidikan</td>
                      <td className="p-2.5">{analysis.metadata.schoolName}</td>
                      <td className="p-2.5 font-semibold bg-slate-50 dark:bg-slate-800/60 w-44">Tahun Perencanaan</td>
                      <td className="p-2.5">Tahun Anggaran {analysis.metadata.targetYear}</td>
                    </tr>
                    <tr className="border-b border-slate-200 dark:border-slate-700">
                      <td className="p-2.5 font-semibold bg-slate-50 dark:bg-slate-800/60">Jenjang</td>
                      <td className="p-2.5">{analysis.metadata.level}</td>
                      <td className="p-2.5 font-semibold bg-slate-50 dark:bg-slate-800/60">Fokus Program Akademik</td>
                      <td className="p-2.5">{analysis.metadata.focusProgram}</td>
                    </tr>
                    <tr>
                      <td className="p-2.5 font-semibold bg-slate-50 dark:bg-slate-800/60">Sumber Data Rapor</td>
                      <td className="p-2.5">
                        Rapor Pendidikan Tahun {analysis.metadata.reportYear} (Pembaruan: {analysis.metadata.updatedDate || '-'})
                      </td>
                      <td className="p-2.5 font-semibold bg-slate-50 dark:bg-slate-800/60">Referensi Lampiran</td>
                      <td className="p-2.5">
                        {activeSourceUrl ? (
                          <a href={activeSourceUrl} target="_blank" rel="noopener noreferrer" className="text-[#0B1F3A] dark:text-[#DFB54D] hover:underline inline-flex items-center gap-1">
                            {activeSourceName}
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          activeSourceName
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            {/* BAGIAN 2 */}
            <section className="space-y-4">
              <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-[#DFB54D] border-b border-slate-200 dark:border-slate-700 pb-1.5">
                BAGIAN 2: RINGKASAN EKSEKUTIF &amp; DIAGNOSIS TEMUAN KUNCI
              </h2>
              <ul className="space-y-2 text-xs sm:text-sm leading-relaxed list-disc pl-5 text-slate-700 dark:text-slate-300">
                {(analysis.executiveSummary || []).map((pt, i) => (
                  <li key={i}>{pt}</li>
                ))}
              </ul>

              {chartData.length > 0 && (
                <div className="pt-2">
                  <div className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                    Perbandingan Skor Indikator Prioritas (Tahun {analysis.metadata.reportYear - 1} vs Tahun {analysis.metadata.reportYear})
                  </div>
                  <div className="h-[260px] rounded-xl border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/40 dark:bg-[#0B172A]/40">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                        <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar dataKey="tahunLalu" name={`Tahun ${analysis.metadata.reportYear - 1}`} fill="#94A3B8" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="tahunIni" name={`Tahun ${analysis.metadata.reportYear}`} fill="#0B1F3A" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </section>

            {/* BAGIAN 3 */}
            <section className="space-y-3">
              <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-[#DFB54D] border-b border-slate-200 dark:border-slate-700 pb-1.5">
                BAGIAN 3: TABEL MATRIKS IDENTIFIKASI INDIKATOR PRIORITAS &amp; AKAR MASALAH (SIKLUS IRB)
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse border border-slate-300 dark:border-slate-700">
                  <thead className="bg-[#0B1F3A] text-white">
                    <tr>
                      <th className="p-2.5 text-left">Indikator Utama</th>
                      <th className="p-2.5 text-left">Capaian &amp; Skor {analysis.metadata.reportYear}</th>
                      <th className="p-2.5 text-left">Tren vs {analysis.metadata.reportYear - 1}</th>
                      <th className="p-2.5 text-left">Akar Masalah (Level 2 &amp; Pendukung)</th>
                      <th className="p-2.5 text-left">Analisis Akar Masalah Akademik</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(analysis.irbMatrix || []).map((row, idx) => {
                      const badge = statusBadgeStyle(row.status);
                      const trend = trendDisplay(row.trendLabel, row.delta);
                      return (
                        <tr key={idx} className="border-b border-slate-200 dark:border-slate-700 align-top">
                          <td className="p-2.5 font-semibold min-w-[160px]">{row.code} {row.indicator}</td>
                          <td className="p-2.5 min-w-[130px] space-y-1">
                            <span className={`inline-block px-1.5 py-0.5 text-[10px] font-bold border rounded ${badge.cls}`}>
                              {badge.label}
                            </span>
                            <div className="font-semibold tabular-nums">Skor: {row.scoreN}</div>
                          </td>
                          <td className={`p-2.5 min-w-[115px] tabular-nums ${trend.cls}`}>{trend.text}</td>
                          <td className="p-2.5 min-w-[190px]">{row.rootCause}</td>
                          <td className="p-2.5 min-w-[220px] leading-relaxed">{row.academicAnalysis}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* BAGIAN 4 */}
            <section className="space-y-3">
              <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-[#DFB54D] border-b border-slate-200 dark:border-slate-700 pb-1.5">
                BAGIAN 4: RANCANGAN 4 PILAR PROGRAM KERJA AKADEMIK &amp; SUPERVISI TAHUN {analysis.metadata.targetYear}
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse border border-slate-300 dark:border-slate-700">
                  <thead className="bg-[#0B1F3A] text-white">
                    <tr>
                      <th className="p-2.5 text-left">Pilar Program Akademik</th>
                      <th className="p-2.5 text-left">Indikator Sasaran</th>
                      <th className="p-2.5 text-left">Strategi &amp; Rincian Kegiatan Operasional</th>
                      <th className="p-2.5 text-left">Jadwal &amp; Pelaksana</th>
                      <th className="p-2.5 text-left">Target Keberhasilan Terukur</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(analysis.fourPillars || []).map((p, idx) => (
                      <tr key={idx} className="border-b border-slate-200 dark:border-slate-700 align-top">
                        <td className="p-2.5 font-semibold min-w-[170px]">{p.pillar}</td>
                        <td className="p-2.5 min-w-[100px]">{p.targetIndicators}</td>
                        <td className="p-2.5 min-w-[240px] leading-relaxed">{p.strategies}</td>
                        <td className="p-2.5 min-w-[150px]">{p.scheduleAndActor}</td>
                        <td className="p-2.5 min-w-[170px]">{p.measurableTarget}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* BAGIAN 5 */}
            <section className="space-y-3">
              <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-[#DFB54D] border-b border-slate-200 dark:border-slate-700 pb-1.5">
                BAGIAN 5: LEMBAR KERJA RENCANA KERJA JANGKA PENDEK (RKJP) TAHUN {analysis.metadata.targetYear}
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse border border-slate-300 dark:border-slate-700">
                  <thead className="bg-[#0B1F3A] text-white">
                    <tr>
                      <th className="p-2.5 text-center w-10">No</th>
                      <th className="p-2.5 text-left">Identifikasi (Indikator Prioritas)</th>
                      <th className="p-2.5 text-left">Akar Masalah</th>
                      <th className="p-2.5 text-left">Kegiatan Benahi</th>
                      <th className="p-2.5 text-left">Penjelasan Implementasi Kegiatan</th>
                      <th className="p-2.5 text-center">Membutuhkan Biaya?</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(analysis.rkjpRows || []).map((r, idx) => (
                      <tr key={idx} className="border-b border-slate-200 dark:border-slate-700 align-top">
                        <td className="p-2.5 text-center tabular-nums">{r.no || idx + 1}</td>
                        <td className="p-2.5 font-medium min-w-[140px]">{r.identification}</td>
                        <td className="p-2.5 min-w-[160px]">{r.rootCause}</td>
                        <td className="p-2.5 font-medium min-w-[170px]">{r.benahiActivity}</td>
                        <td className="p-2.5 min-w-[200px] leading-relaxed">{r.implementationExplanation}</td>
                        <td className="p-2.5 text-center font-semibold">{r.needsBudget}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* BAGIAN 6 */}
            <section className="space-y-3">
              <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-[#DFB54D] border-b border-slate-200 dark:border-slate-700 pb-1.5">
                BAGIAN 6: LEMBAR KERJA RANCANGAN ARKAS TAHUN ANGGARAN {analysis.metadata.targetYear}
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse border border-slate-300 dark:border-slate-700">
                  <thead className="bg-[#0B1F3A] text-white">
                    <tr>
                      <th className="p-2 text-center w-9">No</th>
                      <th className="p-2 text-left">Kegiatan Benahi</th>
                      <th className="p-2 text-left">Penjelasan Implementasi</th>
                      <th className="p-2 text-left">Padanan Kegiatan ARKAS Resmi</th>
                      <th className="p-2 text-left">Uraian Barang/Jasa</th>
                      <th className="p-2 text-center">Bulan</th>
                      <th className="p-2 text-center">Vol &amp; Satuan</th>
                      <th className="p-2 text-right">Estimasi Total (Rp)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(analysis.arkasRows || []).map((r, idx) => (
                      <tr key={idx} className="border-b border-slate-200 dark:border-slate-700 align-top">
                        <td className="p-2 text-center tabular-nums">{r.no || idx + 1}</td>
                        <td className="p-2 min-w-[130px]">{r.benahiActivity}</td>
                        <td className="p-2 min-w-[150px]">{r.implementationExplanation}</td>
                        <td className="p-2 font-medium min-w-[150px]">{r.officialArkasName}</td>
                        <td className="p-2 min-w-[140px]">{r.itemDescription}</td>
                        <td className="p-2 text-center whitespace-nowrap">{r.month}</td>
                        <td className="p-2 text-center whitespace-nowrap">{r.volumeUnit}</td>
                        <td className="p-2 text-right tabular-nums whitespace-nowrap font-medium">
                          {formatRupiah(r.estimatedTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100 dark:bg-slate-800 font-bold text-[#0B1F3A] dark:text-white">
                      <td colSpan={7} className="p-2.5 text-right">
                        TOTAL ESTIMASI ANGGARAN ({analysis.budgetNote || 'Simulasi Estimasi BOSP Reguler'})
                      </td>
                      <td className="p-2.5 text-right tabular-nums whitespace-nowrap">
                        {formatRupiah(totalArkasBudget)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>

            {/* BAGIAN 7 */}
            <section className="space-y-6">
              <div className="space-y-2.5">
                <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-[#DFB54D] border-b border-slate-200 dark:border-slate-700 pb-1.5">
                  BAGIAN 7: CATATAN IMPLEMENTASI, PENGESAHAN &amp; LAMPIRAN DOKUMEN SUMBER
                </h2>
                <ul className="space-y-1.5 text-xs sm:text-sm list-disc pl-5 text-slate-700 dark:text-slate-300 leading-relaxed">
                  {(analysis.implementationNotes || []).map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              </div>

              {/* Blok Pengesahan: Ketua Komite (Kiri) & Kepala Sekolah (Kanan + Stempel) */}
              <div className="pt-4 grid grid-cols-1 sm:grid-cols-2 gap-10 text-xs sm:text-sm">
                <div className="space-y-1">
                  <div className="opacity-0 select-none">.</div>
                  <div>Menyetujui,</div>
                  <div className="font-bold">Ketua Komite Sekolah,</div>
                  <div className="h-20" />
                  <div className={`font-bold ${committeeChairName.trim() ? 'underline underline-offset-2' : ''}`}>
                    {committeeChairName.trim() || '( .................................... )'}
                  </div>
                </div>

                <div className="relative space-y-1">
                  {pdfSettings.showStamp !== false && stampPreviewSrc && (
                    <img
                      src={stampPreviewSrc}
                      alt="Stempel Resmi Sekolah"
                      className="pointer-events-none absolute -left-14 top-4 w-28 h-28 object-contain z-0 opacity-90"
                    />
                  )}
                  <div className="relative z-10 space-y-1">
                    <div>
                      {pdfSettings.signatureLocation || 'Jakarta'}, {formatTanggalID(pdfSettings.signatureDate || getTodayISO())}
                    </div>
                    <div>Mengetahui,</div>
                    <div className="font-bold">
                      {pdfSettings.principalTitle || `Kepala ${analysis.metadata.schoolName},`}
                    </div>
                    <div className="h-20 flex items-center">
                      {pdfSettings.principalSignatureDataUrl && (
                        <img
                          src={pdfSettings.principalSignatureDataUrl}
                          alt="Tanda tangan Kepala Sekolah"
                          className="max-h-16 object-contain"
                        />
                      )}
                    </div>
                    <div className="font-bold underline underline-offset-2">
                      {pdfSettings.principalName || 'AGUS SULAMTO, M.Pd'}
                    </div>
                    {pdfSettings.principalNip && (
                      <div className="text-xs text-slate-600 dark:text-slate-400">
                        {pdfSettings.principalNip}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* LAMPIRAN SKOR MENTAH */}
              <div className="pt-6 border-t border-slate-300 dark:border-slate-700 space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-[#DFB54D]">
                    LAMPIRAN: BUKTI AUTENTIKASI &amp; REKAPITULASI SKOR MENTAH ({rawIndicators.length} Indikator)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Dokumen Sumber: <strong>{activeSourceName}</strong>
                    {activeSourceUrl ? (
                      <>
                        {' '}·{' '}
                        <a href={activeSourceUrl} target="_blank" rel="noopener noreferrer" className="underline">
                          Tautan Lampiran
                        </a>
                      </>
                    ) : null}
                  </p>
                </div>
                <div className="overflow-x-auto max-h-[420px] overflow-y-auto border border-slate-300 dark:border-slate-700 rounded-lg">
                  <table className="w-full text-[11px] border-collapse">
                    <thead className="bg-[#0B1F3A] text-white sticky top-0">
                      <tr>
                        <th className="p-2 text-left">Kode</th>
                        <th className="p-2 text-left">Indikator</th>
                        <th className="p-2 text-center">Lvl</th>
                        <th className="p-2 text-center">Skor {analysis.metadata.reportYear}</th>
                        <th className="p-2 text-center">Skor {analysis.metadata.reportYear - 1}</th>
                        <th className="p-2 text-center">Delta</th>
                        <th className="p-2 text-center">Label Capaian</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rawIndicators.map((ind) => {
                        const badge = statusBadgeStyle(ind.statusLabel);
                        return (
                          <tr key={ind.code} className="border-b border-slate-200 dark:border-slate-800">
                            <td className="p-2 font-mono font-bold">{ind.code}</td>
                            <td className="p-2">{ind.indicator}</td>
                            <td className="p-2 text-center">{ind.level}</td>
                            <td className="p-2 text-center tabular-nums font-medium">{ind.scoreN}</td>
                            <td className="p-2 text-center tabular-nums">{ind.scorePrev}</td>
                            <td className="p-2 text-center tabular-nums">{ind.delta}</td>
                            <td className="p-2 text-center">
                              <span className={`inline-block px-1.5 py-0.5 text-[10px] font-bold border rounded ${badge.cls}`}>
                                {badge.label}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          </article>
        </div>
      )}

      {/* ─── TAB 3: RIWAYAT TERSIMPAN ───────────────────────────────────────── */}
      {tab === 'riwayat' && (
        <div className="space-y-4">
          {loadingHistory ? (
            <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              Memuat riwayat analisis Rapor Pendidikan...
            </div>
          ) : history.length === 0 ? (
            <EmptyState
              icon={<History className="w-5 h-5" />}
              title="Belum ada riwayat analisis tersimpan"
              description="Unggah Rapor Pendidikan di tab Analisis Baru, susun dokumen 7 bagian, lalu klik Simpan Riwayat agar mudah dibuka dan dicetak ulang."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {history.map((rec) => {
                const canDelete = isOwner || isAdmin || rec.ownerId === profile?.uid;
                return (
                  <div
                    key={rec.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] p-5 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Tahun {rec.reportYear} → Program {rec.targetYear} · {rec.rawCount} indikator
                      </div>
                      <h3 className="mt-1 text-sm font-bold text-[#0B1F3A] dark:text-white line-clamp-2">
                        {rec.title}
                      </h3>
                      <div className="mt-1 text-xs text-slate-500 truncate">
                        Sumber: {rec.sourceFileName}
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                      <span className="text-[11px] text-slate-400">
                        {rec.updatedAt ? formatTanggalID(rec.updatedAt) : ''}
                      </span>
                      <div className="flex items-center gap-2">
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(rec)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                            aria-label="Hapus riwayat"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenSaved(rec)}
                          className="text-xs font-semibold text-[#0B1F3A] dark:text-[#DFB54D] hover:underline cursor-pointer"
                        >
                          Buka Laporan
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Studio Kop Surat, TTD & Stempel */}
      <PdfStudioModal
        open={pdfStudioOpen}
        onClose={() => setPdfStudioOpen(false)}
        title={`Laporan Analisis Rapor Pendidikan ${analysis?.metadata.reportYear || ''}`}
        subtitle={analysis?.metadata.schoolName || 'SMP Negeri 97 Jakarta'}
        bodyText={
          analysis
            ? (analysis.executiveSummary || []).map((s) => `- ${s}`).join('\n')
            : ''
        }
        settings={pdfSettings}
        onChangeSettings={setPdfSettings}
        onNotify={(msg, type) => showToast(msg, type)}
        fileName={`analisis-rapor-pendidikan-${analysis?.metadata.reportYear || 'pbd'}`}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Riwayat Analisis?"
        message={`Dokumen "${deleteTarget?.title || ''}" akan dihapus dari riwayat tersimpan. File Excel sumber Anda tidak ikut terhapus.`}
        confirmLabel="Hapus"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteSaved}
      />
    </div>
  );
}
