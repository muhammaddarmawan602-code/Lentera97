import React, { useEffect, useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { Calendar } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { AcademicProgram, CalendarEvent } from '../../types/academic';
import { formatTanggalID, PROGRAM_STATUS_LABELS } from '../../lib/format';
import { formatEventDateRange, getEventColorStyle, isHolidayCategory } from '../../lib/calendarMeta';
import { EmptyState, LoadingRows, PageHeader, StatusText } from '../../components/ui/Primitives';

interface TimelineEntry {
  id: string;
  date: string;
  dateLabel: string;
  title: string;
  kind: 'Agenda' | 'Program Kerja';
  status: string;
  tone: 'navy' | 'green' | 'amber' | 'neutral';
  meta: string;
  dotCls: string;
}

export function TimelineView() {
  const { activeYearId, activeYear } = useWorkspace();
  const [items, setItems] = useState<TimelineEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!activeYearId) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const [eSnap, pSnap] = await Promise.all([
          getDocs(query(collection(db, 'events'), where('academicYearId', '==', activeYearId), limit(100))),
          getDocs(query(collection(db, 'programs'), where('academicYearId', '==', activeYearId), limit(60))),
        ]);
        const list: TimelineEntry[] = [];
        eSnap.docs.forEach((d) => {
          const ev = d.data() as CalendarEvent;
          const style = getEventColorStyle(ev.category);
          const isHol = isHolidayCategory(ev.category);
          list.push({
            id: d.id,
            date: ev.date,
            dateLabel: formatEventDateRange(ev),
            title: ev.title,
            kind: 'Agenda',
            status: isHol ? 'Tanggal Libur' : ev.status === 'selesai' ? 'Selesai' : ev.status === 'berjalan' ? 'Sedang Berjalan' : ev.status === 'ditunda' ? 'Tertunda' : 'Direncanakan',
            tone: ev.status === 'selesai' ? 'green' : ev.status === 'berjalan' ? 'navy' : ev.status === 'ditunda' ? 'amber' : 'neutral',
            meta: isHol ? `${ev.category}${ev.description ? ` · ${ev.description}` : ''}` : `${ev.category} · ${ev.location || '-'}`,
            dotCls: style.dotCls,
          });
        });
        pSnap.docs.forEach((d) => {
          const pr = d.data() as AcademicProgram;
          if (!pr.scheduleStart) return;
          list.push({
            id: d.id,
            date: pr.scheduleStart,
            dateLabel: formatTanggalID(pr.scheduleStart),
            title: pr.name,
            kind: 'Program Kerja',
            status: PROGRAM_STATUS_LABELS[pr.status] || pr.status,
            tone: pr.status === 'selesai' ? 'green' : pr.status === 'sedang_berjalan' ? 'navy' : pr.status === 'ditunda' ? 'amber' : 'neutral',
            meta: `Progres ${pr.progress}% · PJ: ${pr.picName || '-'}`,
            dotCls: 'bg-emerald-600 dark:bg-emerald-400',
          });
        });
        list.sort((a, b) => a.date.localeCompare(b.date));
        if (!cancelled) setItems(list);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [activeYearId]);

  const grouped = items.reduce<Record<string, TimelineEntry[]>>((acc, it) => {
    const key = it.date.slice(0, 7);
    if (!acc[key]) acc[key] = [];
    acc[key].push(it);
    return acc;
  }, {});

  const monthKeys = Object.keys(grouped).sort();
  const monthNames = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Linimasa Akademik"
        subtitle={`Perjalanan kegiatan dan program kerja sepanjang Tahun Pelajaran ${activeYear?.label || '2026/2027'}.`}
      />

      {loading ? (
        <LoadingRows count={4} />
      ) : monthKeys.length === 0 ? (
        <EmptyState
          icon={<Calendar className="w-5 h-5" />}
          title="Linimasa belum terisi"
          description="Tambahkan jadwal pada Kalender Akademik atau tanggal mulai pada Program Kerja agar linimasa tersusun otomatis."
        />
      ) : (
        <div className="space-y-8">
          {monthKeys.map((mk) => {
            const [y, m] = mk.split('-').map(Number);
            const label = `${monthNames[(m || 1) - 1]} ${y}`;
            return (
              <section key={mk}>
                <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-[#DFB54D] pb-2 border-b border-slate-200 dark:border-slate-800">
                  {label}
                </h2>
                <div className="mt-3 space-y-2.5">
                  {grouped[mk].map((it) => (
                    <div
                      key={it.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-4 bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl"
                    >
                      <div className="min-w-0">
                        <div className="text-xs text-slate-500 tabular-nums">
                          {it.dateLabel} · {it.kind}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${it.dotCls}`} />
                          <span className="font-semibold text-[#0B1F3A] dark:text-white">{it.title}</span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 pl-4.5">{it.meta}</div>
                      </div>
                      <StatusText label={it.status} tone={it.tone} />
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
