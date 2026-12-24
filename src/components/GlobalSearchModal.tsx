import React, { useEffect, useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { ArrowRight, Loader2, Search } from 'lucide-react';
import { db } from '../lib/firebase';
import { useWorkspace } from '../contexts/WorkspaceContext';
import { ModuleKey } from '../types/academic';
import { Modal, inputCls } from './ui/Primitives';

interface SearchResultItem {
  id: string;
  title: string;
  subtitle: string;
  module: ModuleKey;
  moduleLabel: string;
}

export function GlobalSearchModal({
  open,
  initialTerm,
  onClose,
  onSelectModule,
}: {
  open: boolean;
  initialTerm: string;
  onClose: () => void;
  onSelectModule: (m: ModuleKey) => void;
}) {
  const { activeYearId, firebaseUser } = useWorkspace();
  const [term, setTerm] = useState(initialTerm);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchResultItem[]>([]);

  useEffect(() => {
    setTerm(initialTerm);
  }, [initialTerm, open]);

  useEffect(() => {
    if (!open || !activeYearId || !term.trim()) {
      setResults([]);
      return;
    }
    let cancelled = false;
    const needle = term.trim().toLowerCase();

    async function runSearch() {
      setLoading(true);
      try {
        const [pSnap, eSnap, tSnap, rSnap, fSnap, jSnap, dSnap] = await Promise.all([
          getDocs(query(collection(db, 'programs'), where('academicYearId', '==', activeYearId), limit(40))),
          getDocs(query(collection(db, 'events'), where('academicYearId', '==', activeYearId), limit(40))),
          getDocs(query(collection(db, 'tasks'), where('academicYearId', '==', activeYearId), limit(40))),
          getDocs(query(collection(db, 'reports'), where('academicYearId', '==', activeYearId), limit(40))),
          getDocs(
            query(
              collection(db, 'files'),
              where('academicYearId', '==', activeYearId),
              where('accessLevel', 'in', ['internal', 'terbatas', 'publik']),
              limit(40)
            )
          ),
          getDocs(
            query(
              collection(db, 'journals'),
              where('academicYearId', '==', activeYearId),
              where('isPrivate', '==', false),
              limit(40)
            )
          ),
          getDocs(query(collection(db, 'download_items'), where('academicYearId', '==', activeYearId), limit(40))),
        ]);

        const found: SearchResultItem[] = [];

        dSnap.docs.forEach((d) => {
          const x = d.data();
          const text = `${x.title || ''} ${x.description || ''} ${x.fileName || ''}`.toLowerCase();
          if (text.includes(needle)) {
            found.push({
              id: `dl-${d.id}`,
              title: x.title,
              subtitle: `${x.status === 'diterbitkan' ? 'Publik' : 'Draf'} · ${x.sourceType || ''}`,
              module: 'unduhan',
              moduleLabel: 'Pusat Unduhan',
            });
          }
        });

        pSnap.docs.forEach((d) => {
          const x = d.data();
          const text = `${x.name || ''} ${x.objective || ''} ${x.picName || ''}`.toLowerCase();
          if (text.includes(needle)) {
            found.push({
              id: `p-${d.id}`,
              title: x.name,
              subtitle: `Progres ${x.progress ?? 0}% · PIC: ${x.picName || '-'}`,
              module: 'program',
              moduleLabel: 'Program Kerja',
            });
          }
        });

        eSnap.docs.forEach((d) => {
          const x = d.data();
          const text = `${x.title || ''} ${x.location || ''} ${x.category || ''}`.toLowerCase();
          if (text.includes(needle)) {
            found.push({
              id: `e-${d.id}`,
              title: x.title,
              subtitle: `${x.date || ''} · ${x.category || ''}`,
              module: 'kalender',
              moduleLabel: 'Kalender Akademik',
            });
          }
        });

        tSnap.docs.forEach((d) => {
          const x = d.data();
          const text = `${x.title || ''} ${x.assigneeName || ''} ${x.notes || ''}`.toLowerCase();
          if (text.includes(needle)) {
            found.push({
              id: `t-${d.id}`,
              title: x.title,
              subtitle: `Tenggat ${x.dueDate || '-'} · ${x.assigneeName || '-'}`,
              module: 'tugas',
              moduleLabel: 'Tugas',
            });
          }
        });

        rSnap.docs.forEach((d) => {
          const x = d.data();
          const text = `${x.title || ''} ${x.reportType || ''}`.toLowerCase();
          if (text.includes(needle)) {
            found.push({
              id: `r-${d.id}`,
              title: x.title,
              subtitle: `${x.reportType || ''} · ${x.status || ''}`,
              module: 'laporan',
              moduleLabel: 'Studio Laporan',
            });
          }
        });

        fSnap.docs.forEach((d) => {
          const x = d.data();
          const text = `${x.name || ''} ${x.category || ''} ${x.summary || ''}`.toLowerCase();
          if (text.includes(needle)) {
            found.push({
              id: `f-${d.id}`,
              title: x.name,
              subtitle: `${x.category || ''} · ${x.sourceType || ''}`,
              module: 'file',
              moduleLabel: 'Pusat File',
            });
          }
        });

        jSnap.docs.forEach((d) => {
          const x = d.data();
          const text = `${x.title || ''} ${x.content || ''}`.toLowerCase();
          if (text.includes(needle) && (!x.isPrivate || x.ownerId === firebaseUser?.uid)) {
            found.push({
              id: `j-${d.id}`,
              title: x.title,
              subtitle: `${x.date || ''} · ${x.entryType || ''}`,
              module: 'buku_kerja',
              moduleLabel: 'Buku Kerja Wakasek',
            });
          }
        });

        if (!cancelled) setResults(found.slice(0, 30));
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    const timer = setTimeout(runSearch, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, term, activeYearId, firebaseUser]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Pencarian Global"
      subtitle="Cari program kerja, agenda, tugas, file, laporan, dan buku kerja pada Tahun Pelajaran aktif."
      size="lg"
    >
      <div className="space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            autoFocus
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Ketik kata kunci pencarian..."
            className={`${inputCls} pl-10`}
          />
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-10 text-slate-500 text-sm gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            Mencari di seluruh modul...
          </div>
        ) : !term.trim() ? (
          <p className="text-center py-8 text-xs text-slate-500 dark:text-slate-400">
            Masukkan kata kunci untuk mencari data akademik pada periode aktif.
          </p>
        ) : results.length === 0 ? (
          <p className="text-center py-8 text-xs text-slate-500 dark:text-slate-400">
            Tidak ditemukan hasil yang cocok untuk &ldquo;{term}&rdquo;.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[50vh] overflow-y-auto">
            {results.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  onSelectModule(r.module);
                  onClose();
                }}
                className="w-full py-3 px-2 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 rounded-lg transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#0B1F3A] dark:text-white truncate">
                    {r.title}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {r.moduleLabel} · {r.subtitle}
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
