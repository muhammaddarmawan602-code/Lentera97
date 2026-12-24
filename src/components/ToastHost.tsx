import React from 'react';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useWorkspace } from '../contexts/WorkspaceContext';

export function ToastHost() {
  const { toasts, dismissToast } = useWorkspace();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-[70] flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {toasts.map((t) => {
        const icon =
          t.type === 'sukses' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : t.type === 'error' ? (
            <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-[#0B1F3A] dark:text-[#DFB54D] shrink-0" />
          );
        return (
          <div
            key={t.id}
            className="pointer-events-auto flex items-start gap-2.5 p-3.5 rounded-xl bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-700 shadow-lg text-sm text-slate-800 dark:text-slate-100"
          >
            {icon}
            <span className="flex-1 text-xs leading-relaxed">{t.text}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              aria-label="Tutup notifikasi"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
