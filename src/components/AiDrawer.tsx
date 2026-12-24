import React, { useState } from 'react';
import { Check, Copy, Loader2, Sparkles, X } from 'lucide-react';
import { useWorkspace } from '../contexts/WorkspaceContext';
import { AiAction, AiMode, callLenteraAi } from '../lib/aiClient';
import { btnPrimaryCls, btnSecondaryCls, inputCls } from './ui/Primitives';

const ACTION_BUTTONS: { id: AiAction; label: string }[] = [
  { id: 'buatkan', label: 'Buatkan' },
  { id: 'perbaiki', label: 'Perbaiki' },
  { id: 'kembangkan', label: 'Kembangkan' },
  { id: 'ringkas', label: 'Ringkas' },
  { id: 'analisis', label: 'Analisis' },
  { id: 'bandingkan', label: 'Bandingkan' },
  { id: 'rekomendasi', label: 'Berikan Rekomendasi' },
];

export function AiDrawer() {
  const {
    aiDrawerOpen,
    aiDrawerContext,
    closeAiDrawer,
    activeYear,
    activeSemester,
    showToast,
    logActivity,
  } = useWorkspace();

  const [mode, setMode] = useState<AiMode>('cepat');
  const [action, setAction] = useState<AiAction>('buatkan');
  const [prompt, setPrompt] = useState('');
  const [result, setResult] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!aiDrawerOpen) return null;

  const handleRun = async (overrideAction?: AiAction) => {
    const act = overrideAction || action;
    if (!prompt.trim() && !result.trim()) {
      showToast('Tuliskan instruksi terlebih dahulu.', 'error');
      return;
    }
    setLoading(true);
    try {
      const res = await callLenteraAi({
        prompt: prompt.trim() || result.trim(),
        action: act,
        mode,
        moduleContext: aiDrawerContext.module,
        academicYear: activeYear?.label || '2026/2027',
        semester: activeSemester?.name || 'Semester 1',
        contextData: aiDrawerContext.contextData || '',
      });
      setResult(res.text);
      await logActivity(`AI (${mode})`, aiDrawerContext.module, prompt.slice(0, 60));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghubungi Asisten AI.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result);
      setCopied(true);
      showToast('Teks disalin ke papan klip.', 'sukses');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast('Gagal menyalin teks.', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="flex-1 bg-black/40" onClick={closeAiDrawer} aria-hidden="true" />
      <aside className="w-full max-w-lg bg-white dark:bg-[#0E1E36] border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col h-full">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[#0B1F3A] dark:text-white font-bold">
              <Sparkles className="w-4 h-4 text-[#C99A2E]" />
              Asisten AI Lentera
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Konteks: {aiDrawerContext.module} · TP {activeYear?.label || '2026/2027'} · {activeSemester?.name || 'Semester 1'}
            </p>
          </div>
          <button
            type="button"
            onClick={closeAiDrawer}
            aria-label="Tutup Asisten AI"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 flex-1 overflow-y-auto space-y-4">
          {/* Mode Selector */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0B172A] rounded-lg">
            <button
              type="button"
              onClick={() => setMode('cepat')}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'cepat'
                  ? 'bg-white dark:bg-[#132B4F] text-[#0B1F3A] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Mode Cepat
            </button>
            <button
              type="button"
              onClick={() => setMode('mendalam')}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'mendalam'
                  ? 'bg-white dark:bg-[#132B4F] text-[#0B1F3A] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Mode Mendalam
            </button>
          </div>

          {/* Action Chips */}
          <div className="flex flex-wrap gap-1.5">
            {ACTION_BUTTONS.map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setAction(btn.id)}
                className={`px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
                  action === btn.id
                    ? 'border-[#C99A2E] bg-[#FDF9EE] dark:bg-[#C99A2E]/20 text-[#8F6814] dark:text-[#DFB54D] font-semibold'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Instruksi atau Draf
            </label>
            <textarea
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Contoh: Buatkan uraian evaluasi pelaksanaan rapat koordinasi awal semester berdasarkan data yang ada..."
              className={inputCls}
            />
          </div>

          <button
            type="button"
            onClick={() => handleRun()}
            disabled={loading}
            className={`${btnPrimaryCls} w-full`}
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Sedang menyusun...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Proses dengan {mode === 'mendalam' ? 'Mode Mendalam' : 'Mode Cepat'}
              </>
            )}
          </button>

          {result && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Hasil Draf (dapat disunting sebelum digunakan)
                </span>
                <button
                  type="button"
                  onClick={() => handleRun('buat_ulang')}
                  className="text-xs font-semibold text-[#8F6814] dark:text-[#DFB54D] hover:underline cursor-pointer"
                >
                  Buat Ulang
                </button>
              </div>
              <textarea
                rows={10}
                value={result}
                onChange={(e) => setResult(e.target.value)}
                className={`${inputCls} leading-relaxed`}
              />
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={handleCopy} className={btnSecondaryCls}>
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copied ? 'Disalin' : 'Salin'}
                </button>
                {aiDrawerContext.onInsert && (
                  <button
                    type="button"
                    onClick={() => {
                      aiDrawerContext.onInsert?.(result);
                      showToast('Draf AI disisipkan ke editor.', 'sukses');
                      closeAiDrawer();
                    }}
                    className={btnPrimaryCls}
                  >
                    Sisipkan ke Dokumen
                  </button>
                )}
              </div>
            </div>
          )}

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Hasil AI merupakan draf bantu yang tidak otomatis mengubah atau menerbitkan dokumen resmi tanpa persetujuan pengguna.
          </p>
        </div>
      </aside>
    </div>
  );
}
