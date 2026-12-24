import React, { useEffect, useState, useCallback } from 'react';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  deleteDoc,
} from 'firebase/firestore';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  CalendarPlus,
  ClipboardPlus,
  FilePlus2,
  FolderPlus,
  Loader2,
  NotebookPen,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { db, generateDocId, handleFirestoreError, OperationType, parseFriendlyError } from '../../lib/firebase';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import {
  AcademicProgram,
  AcademicTask,
  ActivityLog,
  CalendarEvent,
  FileAsset,
  ModuleKey,
  QuickNote,
} from '../../types/academic';
import {
  formatEventDateRange,
  getEffectiveEndDate,
  getEventColorStyle,
  isEventOnDate,
  isHolidayCategory,
} from '../../lib/calendarMeta';
import {
  formatTanggalID,
  getGreetingByTime,
  getTodayISO,
  TASK_PRIORITY_LABELS,
} from '../../lib/format';
import { callLenteraAi } from '../../lib/aiClient';
import { btnGoldCls, btnPrimaryCls, btnSecondaryCls, inputCls, LoadingRows } from '../../components/ui/Primitives';

export function DashboardView({
  onSelectModule,
}: {
  onSelectModule: (m: ModuleKey) => void;
}) {
  const {
    profile,
    firebaseUser,
    activeYearId,
    activeSemesterId,
    activeYear,
    activeSemester,
    isAdmin,
    showToast,
    openAiDrawer,
  } = useWorkspace();

  const [loading, setLoading] = useState(true);
  const [programs, setPrograms] = useState<AcademicProgram[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [tasks, setTasks] = useState<AcademicTask[]>([]);
  const [files, setFiles] = useState<FileAsset[]>([]);
  const [notes, setNotes] = useState<QuickNote[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);

  const [noteInput, setNoteInput] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const [aiAdvice, setAiAdvice] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  const loadData = useCallback(async () => {
    if (!firebaseUser || !activeYearId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [pSnap, eSnap, tSnap, fSnap, nSnap] = await Promise.all([
        getDocs(query(collection(db, 'programs'), where('academicYearId', '==', activeYearId), limit(50))),
        getDocs(query(collection(db, 'events'), where('academicYearId', '==', activeYearId), limit(50))),
        getDocs(query(collection(db, 'tasks'), where('academicYearId', '==', activeYearId), limit(50))),
        getDocs(query(collection(db, 'files'), where('accessLevel', 'in', ['internal', 'terbatas', 'publik']), limit(20))),
        getDocs(query(collection(db, 'quick_notes'), where('ownerId', '==', firebaseUser.uid), limit(10))),
      ]);

      setPrograms(pSnap.docs.map((d) => ({ id: d.id, ...d.data() } as AcademicProgram)));
      setEvents(eSnap.docs.map((d) => ({ id: d.id, ...d.data() } as CalendarEvent)));
      setTasks(tSnap.docs.map((d) => ({ id: d.id, ...d.data() } as AcademicTask)));
      setFiles(fSnap.docs.map((d) => ({ id: d.id, ...d.data() } as FileAsset)));
      setNotes(nSnap.docs.map((d) => ({ id: d.id, ...d.data() } as QuickNote)));

      try {
        const logQuery = isAdmin
          ? query(collection(db, 'activity_logs'), limit(8))
          : query(collection(db, 'activity_logs'), where('actorUid', '==', firebaseUser.uid), limit(8));
        const lSnap = await getDocs(logQuery);
        const rows = lSnap.docs.map((d) => ({ id: d.id, ...d.data() } as ActivityLog));
        rows.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setLogs(rows);
      } catch {
        setLogs([]);
      }
    } catch (error) {
      showToast(parseFriendlyError(error), 'error');
      handleFirestoreError(error, OperationType.LIST, 'dashboard');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, activeYearId, isAdmin, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddQuickNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !noteInput.trim()) return;
    setSavingNote(true);
    try {
      const id = generateDocId('note');
      await setDoc(doc(db, 'quick_notes', id), {
        content: noteInput.trim().slice(0, 2000),
        ownerId: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNoteInput('');
      showToast('Catatan cepat tersimpan.', 'sukses');
      await loadData();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSavingNote(false);
    }
  };

  const handleDeleteNote = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'quick_notes', id));
      setNotes((prev) => prev.filter((n) => n.id !== id));
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    }
  };

  const today = getTodayISO();
  const next7 = new Date();
  next7.setDate(next7.getDate() + 7);
  const next7ISO = `${next7.getFullYear()}-${String(next7.getMonth() + 1).padStart(2, '0')}-${String(
    next7.getDate()
  ).padStart(2, '0')}`;

  const activePrograms = programs.filter((p) => p.status === 'sedang_berjalan');
  const openTasks = tasks.filter((t) => t.status !== 'selesai');
  const dueSoonTasks = openTasks.filter((t) => t.dueDate >= today && t.dueDate <= next7ISO);
  const overdueTasks = openTasks.filter((t) => t.dueDate < today);
  const upcomingEvents = events
    .filter((ev) => ev.date <= next7ISO && getEffectiveEndDate(ev) >= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const todayEvents = events.filter((ev) => isEventOnDate(ev, today));

  const priorityTasks = [...overdueTasks, ...dueSoonTasks]
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 5);

  const chartData = programs.slice(0, 7).map((p) => ({
    name: p.name.length > 18 ? `${p.name.slice(0, 18)}…` : p.name,
    progres: p.progress,
  }));

  const handleGenerateAdvice = async () => {
    setAiLoading(true);
    try {
      const summary = [
        `Jumlah program kerja periode ini: ${programs.length} (${activePrograms.length} sedang berjalan).`,
        `Tugas belum selesai: ${openTasks.length}, terlambat: ${overdueTasks.length}, mendekati tenggat 7 hari: ${dueSoonTasks.length}.`,
        `Agenda hari ini: ${todayEvents.length}, 7 hari ke depan: ${upcomingEvents.length}.`,
        programs.slice(0, 6).map((p) => `- Program: ${p.name} (progres ${p.progress}%, status ${p.status})`).join('\n'),
        priorityTasks.map((t) => `- Tugas prioritas: ${t.title} (tenggat ${t.dueDate}, status ${t.status})`).join('\n'),
      ].join('\n');

      const res = await callLenteraAi({
        prompt: 'Berikan 3 rekomendasi prioritas tindakan singkat dan konkret untuk Wakasek Akademik hari ini berdasarkan data yang tersedia.',
        action: 'rekomendasi',
        mode: 'cepat',
        moduleContext: 'Beranda / Pusat Kendali',
        academicYear: activeYear?.label || '2026/2027',
        semester: activeSemester?.name || 'Semester 1',
        contextData: summary,
      });
      setAiAdvice(res.text);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat rekomendasi AI.', 'error');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Greeting Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-semibold text-[#8F6814] dark:text-[#DFB54D]">
            {formatTanggalID(new Date())} · TP {activeYear?.label || '2026/2027'} · {activeSemester?.name || 'Semester 1'}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-[#0B1F3A] dark:text-white tracking-tight">
            {getGreetingByTime()}, {profile?.displayName || 'Wakasek Akademik'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Ringkasan operasional akademik SMP Negeri 97 Jakarta berdasarkan data tersimpan pada periode aktif.
          </p>
        </div>

        {/* Quick Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => onSelectModule('kalender')} className={btnSecondaryCls}>
            <CalendarPlus className="w-4 h-4" />
            Tambah Agenda
          </button>
          <button type="button" onClick={() => onSelectModule('program')} className={btnSecondaryCls}>
            <ClipboardPlus className="w-4 h-4" />
            Program Kerja
          </button>
          <button type="button" onClick={() => onSelectModule('laporan')} className={btnSecondaryCls}>
            <FilePlus2 className="w-4 h-4" />
            Buat Laporan
          </button>
          <button type="button" onClick={() => onSelectModule('file')} className={btnSecondaryCls}>
            <FolderPlus className="w-4 h-4" />
            Unggah File
          </button>
          <button
            type="button"
            onClick={() => openAiDrawer('Pusat Kendali')}
            className={btnGoldCls}
          >
            <Sparkles className="w-4 h-4" />
            Tanya AI
          </button>
        </div>
      </div>

      {/* Live KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Program Kerja Aktif', value: `${activePrograms.length} / ${programs.length}`, sub: 'Sedang berjalan periode ini', target: 'program' as ModuleKey },
          { label: 'Tugas Belum Selesai', value: String(openTasks.length), sub: overdueTasks.length > 0 ? `${overdueTasks.length} melewati tenggat` : 'Tidak ada yang terlambat', target: 'tugas' as ModuleKey },
          { label: 'Mendekati Tenggat', value: String(dueSoonTasks.length), sub: 'Dalam 7 hari ke depan', target: 'tugas' as ModuleKey },
          { label: 'Agenda 7 Hari Ke Depan', value: String(upcomingEvents.length), sub: `${todayEvents.length} agenda hari ini`, target: 'kalender' as ModuleKey },
        ].map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={() => onSelectModule(kpi.target)}
            className="text-left p-5 rounded-xl bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 hover:border-[#C99A2E] transition-colors cursor-pointer"
          >
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{kpi.label}</div>
            <div className="mt-2 text-3xl font-bold text-[#0B1F3A] dark:text-white tabular-nums font-display">
              {loading ? '—' : kpi.value}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{kpi.sub}</div>
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingRows count={4} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left 8 columns */}
          <div className="lg:col-span-8 space-y-6">
            {/* Prioritas Hari Ini */}
            <section className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                  Prioritas Hari Ini
                </h2>
                <button
                  type="button"
                  onClick={() => onSelectModule('tugas')}
                  className="text-xs font-semibold text-[#8F6814] dark:text-[#DFB54D] hover:underline cursor-pointer"
                >
                  Kelola semua tugas
                </button>
              </div>
              {priorityTasks.length === 0 && todayEvents.length === 0 ? (
                <p className="py-6 text-sm text-slate-500 dark:text-slate-400">
                  Belum ada tugas mendesak atau agenda pada hari ini. Tambahkan program kerja, tugas, atau agenda baru untuk mulai memantau pekerjaan.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {todayEvents.map((ev) => (
                    <div key={ev.id} className="py-3 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#0B1F3A] dark:text-white truncate">
                          {ev.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Agenda Hari Ini · {ev.startTime || '-'} · {ev.location || 'Lokasi belum ditentukan'}
                        </div>
                      </div>
                      <span className="text-xs font-medium text-[#1D3C6A] dark:text-[#93B4E5] whitespace-nowrap">
                        {ev.category}
                      </span>
                    </div>
                  ))}
                  {priorityTasks.map((t) => (
                    <div key={t.id} className="py-3 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#0B1F3A] dark:text-white truncate">
                          {t.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Tenggat {formatTanggalID(t.dueDate)} · {t.assigneeName || 'Belum ditugaskan'} · Prioritas {TASK_PRIORITY_LABELS[t.priority]}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-semibold whitespace-nowrap ${
                          t.dueDate < today
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {t.dueDate < today ? 'Terlambat' : 'Mendekati Tenggat'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Program Progress Chart */}
            <section className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                  Ringkasan Progres Program Kerja
                </h2>
                <button
                  type="button"
                  onClick={() => onSelectModule('program')}
                  className="text-xs font-semibold text-[#8F6814] dark:text-[#DFB54D] hover:underline cursor-pointer"
                >
                  Buka Program Kerja
                </button>
              </div>
              {chartData.length === 0 ? (
                <p className="py-8 text-sm text-slate-500 dark:text-slate-400 text-center">
                  Grafik akan muncul otomatis setelah Program Kerja ditambahkan pada periode aktif ini.
                </p>
              ) : (
                <div className="h-64 mt-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} angle={-12} textAnchor="end" height={46} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} unit="%" />
                      <Tooltip
                        formatter={(val) => [`${val}%`, 'Progres']}
                        contentStyle={{
                          borderRadius: '8px',
                          border: '1px solid #E2E8F0',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="progres" fill="#0B1F3A" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            {/* Recent Documents & Team Activity */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <section className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">Dokumen Terbaru</h3>
                  <button type="button" onClick={() => onSelectModule('file')} className="text-xs text-[#8F6814] dark:text-[#DFB54D] hover:underline cursor-pointer">
                    Lihat semua
                  </button>
                </div>
                {files.length === 0 ? (
                  <p className="py-5 text-xs text-slate-500">Belum ada file atau tautan ditambahkan.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800 mt-1">
                    {files.slice(0, 5).map((f) => (
                      <li key={f.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{f.name}</span>
                        <span className="text-slate-500 whitespace-nowrap">{f.category}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white pb-3 border-b border-slate-100 dark:border-slate-800">
                  Aktivitas Tim Terbaru
                </h3>
                {logs.length === 0 ? (
                  <p className="py-5 text-xs text-slate-500">Riwayat aktivitas akan tercatat saat Anda mulai bekerja.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800 mt-1">
                    {logs.slice(0, 5).map((l) => (
                      <li key={l.id} className="py-2.5 text-xs">
                        <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                          {l.actorName} · {l.action}
                        </div>
                        <div className="text-slate-500 truncate">
                          {l.module} · {l.targetTitle}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>

          {/* Right 4 columns */}
          <div className="lg:col-span-4 space-y-6">
            {/* Rekomendasi Asisten AI */}
            <section className="bg-[#0B1F3A] text-white rounded-xl p-5 border border-[#1D3C6A]">
              <div className="flex items-center gap-2 text-sm font-bold text-[#DFB54D]">
                <Sparkles className="w-4 h-4" />
                Rekomendasi Tindakan AI
              </div>
              <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                Minta Asisten AI menganalisis daftar program, agenda, dan tugas aktif Anda pada periode ini.
              </p>
              {aiAdvice && (
                <div className="mt-3 p-3 rounded-lg bg-white/10 text-xs text-slate-100 leading-relaxed whitespace-pre-wrap max-h-60 overflow-y-auto">
                  {aiAdvice}
                </div>
              )}
              <button
                type="button"
                onClick={handleGenerateAdvice}
                disabled={aiLoading}
                className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#C99A2E] hover:bg-[#B0821C] text-[#061224] transition-colors cursor-pointer disabled:opacity-60"
              >
                {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                {aiLoading ? 'Menganalisis data...' : 'Buat Rekomendasi Hari Ini'}
              </button>
            </section>

            {/* Agenda 7 Hari Ke Depan */}
            <section className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                  Agenda 7 Hari Ke Depan
                </h3>
                <button
                  type="button"
                  onClick={() => onSelectModule('kalender')}
                  className="text-xs text-[#8F6814] dark:text-[#DFB54D] hover:underline cursor-pointer"
                >
                  Kalender
                </button>
              </div>
              {upcomingEvents.length === 0 ? (
                <p className="py-5 text-xs text-slate-500">Belum ada agenda terjadwal dalam 7 hari ke depan.</p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 mt-1">
                  {upcomingEvents.slice(0, 6).map((ev) => {
                    const style = getEventColorStyle(ev.category);
                    const isHol = isHolidayCategory(ev.category);
                    return (
                      <li key={ev.id} className="py-2.5 text-xs">
                        <div className="flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${style.dotCls}`} />
                          <span className="font-semibold text-[#0B1F3A] dark:text-white truncate">{ev.title}</span>
                        </div>
                        <div className="text-slate-500 mt-0.5 pl-4 tabular-nums">
                          {formatEventDateRange(ev)} · {isHol ? 'Libur Penuh' : `${ev.startTime || '-'} · ${ev.location || '-'}`}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Catatan Cepat */}
            <section className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0B1F3A] dark:text-white pb-3 border-b border-slate-100 dark:border-slate-800">
                <NotebookPen className="w-4 h-4 text-[#C99A2E]" />
                Catatan Cepat Pribadi
              </div>
              <form onSubmit={handleAddQuickNote} className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Tulis gagasan atau pengingat..."
                  className={inputCls}
                />
                <button type="submit" disabled={savingNote || !noteInput.trim()} className={btnPrimaryCls}>
                  Simpan
                </button>
              </form>
              {notes.length > 0 && (
                <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                  {notes.map((n) => (
                    <li key={n.id} className="py-2 flex items-start justify-between gap-2 text-xs">
                      <span className="text-slate-700 dark:text-slate-300 leading-relaxed">{n.content}</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteNote(n.id)}
                        aria-label="Hapus catatan"
                        className="text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
