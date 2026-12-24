import React, { useEffect, useState } from 'react';
import { collection, doc, getDocs, limit, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import {
  Check,
  Copy,
  Download,
  FilePlus2,
  Loader2,
  RefreshCw,
  Sparkles,
  Zap,
  Brain,
} from 'lucide-react';
import { db, generateDocId, parseFriendlyError } from '../../lib/firebase';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { AiAction, AiMode, callLenteraAi } from '../../lib/aiClient';
import { DEFAULT_PDF_SETTINGS, generateProfessionalPdf } from '../../lib/pdfGenerator';
import {
  btnGoldCls,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
  labelCls,
  PageHeader,
} from '../../components/ui/Primitives';

const ACTIONS: { id: AiAction; label: string }[] = [
  { id: 'buatkan', label: 'Buatkan' },
  { id: 'perbaiki', label: 'Perbaiki' },
  { id: 'kembangkan', label: 'Kembangkan' },
  { id: 'ringkas', label: 'Ringkas' },
  { id: 'analisis', label: 'Analisis' },
  { id: 'bandingkan', label: 'Bandingkan' },
  { id: 'rekomendasi', label: 'Berikan Rekomendasi' },
  { id: 'buat_ulang', label: 'Buat Ulang' },
];

const CONTEXT_SOURCES = [
  { key: 'bebas', label: 'Tanpa konteks tambahan' },
  { key: 'program', label: 'Program Kerja periode aktif' },
  { key: 'kalender', label: 'Agenda Kalender periode aktif' },
  { key: 'tugas', label: 'Tugas & Tindak Lanjut periode aktif' },
  { key: 'file', label: 'Dokumen & Arsip Digital aktif' },
];

export function AiAssistantView() {
  const {
    firebaseUser,
    activeYearId,
    activeSemesterId,
    activeYear,
    activeSemester,
    canEdit,
    showToast,
    logActivity,
  } = useWorkspace();

  const [mode, setMode] = useState<AiMode>('cepat');
  const [action, setAction] = useState<AiAction>('buatkan');
  const [sourceKey, setSourceKey] = useState('bebas');
  const [contextSummary, setContextSummary] = useState('');
  const [loadingContext, setLoadingContext] = useState(false);

  const [docTitle, setDocTitle] = useState('Draf Dokumen Akademik');
  const [prompt, setPrompt] = useState('');
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [savingReport, setSavingReport] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function loadContext() {
      if (sourceKey === 'bebas' || !activeYearId) {
        setContextSummary('');
        return;
      }
      setLoadingContext(true);
      try {
        let lines: string[] = [];
        if (sourceKey === 'program') {
          const snap = await getDocs(
            query(collection(db, 'programs'), where('academicYearId', '==', activeYearId), limit(25))
          );
          lines = snap.docs.map((d) => {
            const x = d.data();
            return `- ${x.name} (Status: ${x.status}, Progres: ${x.progress}%, PIC: ${x.picName || '-'})`;
          });
        } else if (sourceKey === 'kalender') {
          const snap = await getDocs(
            query(collection(db, 'events'), where('academicYearId', '==', activeYearId), limit(25))
          );
          lines = snap.docs.map((d) => {
            const x = d.data();
            return `- ${x.date}: ${x.title} (${x.category}, Status: ${x.status})`;
          });
        } else if (sourceKey === 'tugas') {
          const snap = await getDocs(
            query(collection(db, 'tasks'), where('academicYearId', '==', activeYearId), limit(25))
          );
          lines = snap.docs.map((d) => {
            const x = d.data();
            return `- ${x.title} (Tenggat: ${x.dueDate}, Status: ${x.status}, Prioritas: ${x.priority})`;
          });
        } else if (sourceKey === 'file') {
          const snap = await getDocs(
            query(
              collection(db, 'files'),
              where('academicYearId', '==', activeYearId),
              where('accessLevel', 'in', ['internal', 'terbatas', 'publik']),
              limit(25)
            )
          );
          lines = snap.docs.map((d) => {
            const x = d.data();
            return `- ${x.name} (Kategori: ${x.category}, Ringkasan: ${x.summary || '-'})`;
          });
        }
        if (!cancelled) {
          setContextSummary(
            lines.length > 0
              ? lines.join('\n')
              : 'Belum ada data tercatat pada modul ini untuk periode aktif.'
          );
        }
      } catch {
        if (!cancelled) setContextSummary('');
      } finally {
        if (!cancelled) setLoadingContext(false);
      }
    }
    loadContext();
    return () => {
      cancelled = true;
    };
  }, [sourceKey, activeYearId]);

  const handleGenerate = async (overrideAction?: AiAction) => {
    const act = overrideAction || action;
    if (!prompt.trim() && !output.trim()) {
      showToast('Tuliskan instruksi atau isi naskah terlebih dahulu.', 'error');
      return;
    }
    setAction(act);
    setLoading(true);
    try {
      const res = await callLenteraAi({
        prompt: prompt.trim() || `Terapkan aksi "${act}" pada naskah berikut.`,
        action: act,
        mode,
        moduleContext:
          CONTEXT_SOURCES.find((c) => c.key === sourceKey)?.label || 'Asisten AI Lentera',
        academicYear: activeYear?.label || '2026/2027',
        semester: activeSemester?.name || 'Semester 1',
        contextData: contextSummary || undefined,
        attachedSources: act !== 'buatkan' && output.trim() ? output.trim() : undefined,
      });
      setOutput(res.text);
      await logActivity(`menjalankan Asisten AI (${mode})`, 'Asisten AI Lentera', docTitle);
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!output.trim()) return;
    await navigator.clipboard.writeText(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
    showToast('Teks berhasil disalin.', 'sukses');
  };

  const handleSaveAsReport = async () => {
    if (!firebaseUser || !activeYearId || !activeSemesterId || !output.trim()) {
      showToast('Belum ada hasil untuk disimpan sebagai draf laporan.', 'error');
      return;
    }
    setSavingReport(true);
    try {
      const id = generateDocId('rep');
      await setDoc(doc(db, 'reports', id), {
        title: (docTitle.trim() || 'Draf Laporan dari Asisten AI').slice(0, 250),
        reportType: 'Dokumen Akademik Lainnya',
        content: output.trim().slice(0, 30000),
        dataSources: `Asisten AI Lentera (Mode ${mode}) · Sumber: ${
          CONTEXT_SOURCES.find((c) => c.key === sourceKey)?.label || 'Instruksi manual'
        }`,
        status: 'draf',
        reviewNotes: '',
        approvedByName: '',
        paperSize: 'A4',
        orientation: 'portrait',
        academicYearId: activeYearId,
        semesterId: activeSemesterId,
        ownerId: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logActivity('menyimpan draf dari Asisten AI', 'Studio Laporan', docTitle);
      showToast('Draf tersimpan di Studio Laporan.', 'sukses');
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSavingReport(false);
    }
  };

  const handleExportPdf = async () => {
    if (!output.trim()) {
      showToast('Belum ada naskah untuk diekspor ke PDF.', 'error');
      return;
    }
    await generateProfessionalPdf({
      title: docTitle.trim() || 'Draf Dokumen Akademik',
      subtitle: `Tahun Pelajaran ${activeYear?.label || '2026/2027'} · ${activeSemester?.name || 'Semester 1'} · Draf Asisten AI`,
      bodyText: output,
      settings: {
        ...DEFAULT_PDF_SETTINGS,
        academicYearLabel: activeYear?.label || '2026/2027',
      },
      fileName: docTitle || 'draf-lentera-ai',
    });
    showToast('PDF berhasil diunduh.', 'sukses');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Asisten AI Lentera"
        subtitle="Mitra berpikir dan penyusun naskah akademik SMP Negeri 97 Jakarta. Setiap hasil AI berstatus draf dan perlu ditinjau sebelum disahkan."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Input Controls */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] p-5 space-y-4">
            <div>
              <label className={labelCls}>Mode Penalaran</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('cepat')}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    mode === 'cepat'
                      ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white dark:border-[#C99A2E] dark:bg-[#C99A2E] dark:text-[#061224]'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Zap className="w-4 h-4 shrink-0" />
                  <div>
                    <div className="text-xs font-bold">Mode Cepat</div>
                    <div className="text-[11px] opacity-80">Ringkas & responsif</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('mendalam')}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    mode === 'mendalam'
                      ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white dark:border-[#C99A2E] dark:bg-[#C99A2E] dark:text-[#061224]'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Brain className="w-4 h-4 shrink-0" />
                  <div>
                    <div className="text-xs font-bold">Mode Mendalam</div>
                    <div className="text-[11px] opacity-80">Analisis terstruktur</div>
                  </div>
                </button>
              </div>
            </div>

            <div>
              <label className={labelCls}>Sumber Konteks Periode Aktif</label>
              <select
                value={sourceKey}
                onChange={(e) => setSourceKey(e.target.value)}
                className={inputCls}
              >
                {CONTEXT_SOURCES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
              {loadingContext && (
                <p className="mt-1 text-xs text-slate-400">Memuat ringkasan data periode...</p>
              )}
              {contextSummary && !loadingContext && (
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-3 whitespace-pre-line">
                  {contextSummary}
                </p>
              )}
            </div>

            <div>
              <label className={labelCls}>Judul Draf Dokumen</label>
              <input
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="Contoh: Analisis Pelaksanaan Program Literasi"
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>Instruksi untuk Asisten AI</label>
              <textarea
                rows={5}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Jelaskan dokumen, ringkasan, atau analisis yang Anda butuhkan dalam konteks akademik..."
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>Pilih Aksi</label>
              <div className="flex flex-wrap gap-1.5">
                {ACTIONS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    disabled={loading}
                    onClick={() => handleGenerate(a.id)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer disabled:opacity-60 ${
                      action === a.id
                        ? 'border-[#C99A2E] bg-[#FDF9EE] dark:bg-[#C99A2E]/15 text-[#8F6814] dark:text-[#DFB54D]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => handleGenerate()}
              className={`${btnPrimaryCls} w-full`}
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {loading ? 'Sedang menyusun jawaban...' : 'Jalankan Asisten AI'}
            </button>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Asisten AI tidak mengarang nilai murid atau data resmi. Seluruh angka harus berasal dari sumber konteks atau dokumen yang Anda unggah.
            </p>
          </div>
        </div>

        {/* Editable Output Canvas */}
        <div className="lg:col-span-7 flex flex-col">
          <div className="flex-1 flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                  Ruang Sunting Hasil (Draf)
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Anda dapat menyunting langsung teks di bawah sebelum menyimpan atau mengunduh PDF.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleGenerate('buat_ulang')}
                  disabled={loading || !prompt.trim()}
                  className={btnSecondaryCls}
                  title="Buat ulang respons"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Ulang
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  disabled={!output.trim()}
                  className={btnSecondaryCls}
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Disalin' : 'Salin'}
                </button>
              </div>
            </div>

            <textarea
              value={output}
              onChange={(e) => setOutput(e.target.value)}
              placeholder="Hasil susunan Asisten AI akan tampil di sini. Anda juga dapat menempelkan naskah untuk diperbaiki, diringkas, atau dianalisis."
              className="flex-1 min-h-[380px] p-5 text-sm leading-relaxed bg-transparent text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none resize-y font-sans"
            />

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B172A]/70 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleExportPdf}
                disabled={!output.trim()}
                className={btnSecondaryCls}
              >
                <Download className="w-4 h-4" />
                Unduh PDF
              </button>
              {canEdit && (
                <button
                  type="button"
                  onClick={handleSaveAsReport}
                  disabled={savingReport || !output.trim()}
                  className={btnGoldCls}
                >
                  <FilePlus2 className="w-4 h-4" />
                  {savingReport ? 'Menyimpan...' : 'Simpan ke Studio Laporan'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
