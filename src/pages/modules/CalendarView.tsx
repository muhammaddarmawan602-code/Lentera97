import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Calendar as CalendarIcon, CalendarOff, ChevronLeft, ChevronRight, Download, Edit2, Plus, Trash2 } from 'lucide-react';
import { db, generateDocId, parseFriendlyError } from '../../lib/firebase';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { AcademicProgram, CalendarEvent } from '../../types/academic';
import { getTodayISO } from '../../lib/format';
import { generateProfessionalPdf, loadSavedPdfSettings } from '../../lib/pdfGenerator';
import {
  ALL_EVENT_CATEGORIES,
  ASSESSMENT_CATEGORIES,
  CalendarEventGroup,
  formatEventDateRange,
  getEffectiveEndDate,
  getEventColorStyle,
  getEventGroup,
  HOLIDAY_CATEGORIES,
  isEventInMonth,
  isEventInMonthOnly,
  isEventOnDate,
  isHolidayCategory,
  PROGRAM_CATEGORIES,
} from '../../lib/calendarMeta';
import {
  btnPrimaryCls,
  btnSecondaryCls,
  ConfirmDialog,
  EmptyState,
  inputCls,
  labelCls,
  LoadingRows,
  Modal,
  PageHeader,
  StatusText,
} from '../../components/ui/Primitives';

const EVENT_STATUS_LABELS: Record<string, string> = {
  direncanakan: 'Direncanakan',
  berjalan: 'Berjalan',
  selesai: 'Selesai',
  ditunda: 'Ditunda',
};

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function CalendarView() {
  const { firebaseUser, activeYearId, activeSemesterId, activeYear, activeSemester, canEdit, showToast, logActivity } =
    useWorkspace();

  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [programs, setPrograms] = useState<AcademicProgram[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'bulanan' | 'daftar' | 'tahunan'>('bulanan');
  const [groupFilter, setGroupFilter] = useState<'semua' | CalendarEventGroup>('semua');
  const [monthCursor, setMonthCursor] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const [deleting, setDeleting] = useState<CalendarEvent | null>(null);
  const [saving, setSaving] = useState(false);

  const [formType, setFormType] = useState<CalendarEventGroup>('program');
  const [form, setForm] = useState({
    title: '',
    description: '',
    date: getTodayISO(),
    endDate: '',
    startTime: '08:00',
    endTime: '10:00',
    location: '',
    picName: '',
    participants: '',
    category: PROGRAM_CATEGORIES[0] as string,
    status: 'direncanakan' as CalendarEvent['status'],
    recurrence: 'tidak' as NonNullable<CalendarEvent['recurrence']>,
    programId: '',
  });

  const loadData = useCallback(async () => {
    if (!activeYearId) return;
    setLoading(true);
    try {
      const [eSnap, pSnap] = await Promise.all([
        getDocs(query(collection(db, 'events'), where('academicYearId', '==', activeYearId), limit(200))),
        getDocs(query(collection(db, 'programs'), where('academicYearId', '==', activeYearId), limit(60))),
      ]);
      const rows = eSnap.docs.map((d) => ({ id: d.id, ...d.data() } as CalendarEvent));
      rows.sort((a, b) => a.date.localeCompare(b.date));
      setEvents(rows);
      setPrograms(pSnap.docs.map((d) => ({ id: d.id, ...d.data() } as AcademicProgram)));
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [activeYearId, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const counts = useMemo(() => {
    let libur = 0;
    let asesmen = 0;
    let program = 0;
    for (const ev of events) {
      const g = getEventGroup(ev.category);
      if (g === 'libur') libur += 1;
      else if (g === 'asesmen') asesmen += 1;
      else program += 1;
    }
    return { semua: events.length, libur, asesmen, program };
  }, [events]);

  const filteredEvents = useMemo(() => {
    if (groupFilter === 'semua') return events;
    return events.filter((ev) => getEventGroup(ev.category) === groupFilter);
  }, [events, groupFilter]);

  const openCreate = (presetType: CalendarEventGroup = 'program', presetDate?: string) => {
    setEditing(null);
    setFormType(presetType);
    const defaultCategory =
      presetType === 'libur'
        ? HOLIDAY_CATEGORIES[0]
        : presetType === 'asesmen'
        ? ASSESSMENT_CATEGORIES[0]
        : PROGRAM_CATEGORIES[0];
    setForm({
      title: '',
      description: '',
      date: presetDate || getTodayISO(),
      endDate: '',
      startTime: presetType === 'libur' ? '' : '08:00',
      endTime: presetType === 'libur' ? '' : presetType === 'asesmen' ? '12:00' : '10:00',
      location: '',
      picName: '',
      participants: '',
      category: defaultCategory,
      status: 'direncanakan',
      recurrence: 'tidak',
      programId: '',
    });
    setModalOpen(true);
  };

  const openEdit = (ev: CalendarEvent) => {
    setEditing(ev);
    const detectedGroup = getEventGroup(ev.category);
    setFormType(detectedGroup);
    setForm({
      title: ev.title,
      description: ev.description || '',
      date: ev.date,
      endDate: ev.endDate && ev.endDate > ev.date ? ev.endDate : '',
      startTime: ev.startTime || '',
      endTime: ev.endTime || '',
      location: ev.location || '',
      picName: ev.picName || '',
      participants: ev.participants || '',
      category: ev.category,
      status: ev.status,
      recurrence: ev.recurrence || 'tidak',
      programId: ev.programId || '',
    });
    setModalOpen(true);
  };

  const handleSwitchFormType = (nextType: CalendarEventGroup) => {
    setFormType(nextType);
    const nextCategory =
      nextType === 'libur'
        ? HOLIDAY_CATEGORIES[0]
        : nextType === 'asesmen'
        ? ASSESSMENT_CATEGORIES[0]
        : PROGRAM_CATEGORIES[0];
    setForm((prev) => ({
      ...prev,
      category: nextCategory,
      startTime: nextType === 'libur' ? '' : prev.startTime || '08:00',
      endTime: nextType === 'libur' ? '' : prev.endTime || '10:00',
      programId: nextType === 'libur' ? '' : prev.programId,
      location: nextType === 'libur' ? '' : prev.location,
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !form.title.trim()) return;
    if (form.endDate && form.endDate < form.date) {
      showToast('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.', 'error');
      return;
    }
    setSaving(true);
    try {
      const isHoliday = formType === 'libur' || isHolidayCategory(form.category);
      const normalizedEndDate = form.endDate && form.endDate >= form.date ? form.endDate : '';
      const payload = {
        title: form.title.trim().slice(0, 200),
        description: form.description.trim().slice(0, 2000),
        date: form.date,
        endDate: normalizedEndDate,
        startTime: isHoliday ? '' : form.startTime,
        endTime: isHoliday ? '' : form.endTime,
        location: isHoliday ? '' : form.location.trim().slice(0, 200),
        picName: form.picName.trim().slice(0, 120),
        participants: form.participants.trim().slice(0, 500),
        category: form.category,
        status: form.status,
        recurrence: form.recurrence,
        programId: isHoliday ? '' : form.programId,
      };

      if (editing) {
        await updateDoc(doc(db, 'events', editing.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        await logActivity('Memperbarui agenda', 'Kalender Akademik', payload.title);
        showToast(isHoliday ? 'Tanggal libur diperbarui.' : 'Agenda diperbarui.', 'sukses');
      } else {
        const id = generateDocId('evt');
        await setDoc(doc(db, 'events', id), {
          ...payload,
          academicYearId: activeYearId,
          semesterId: activeSemesterId,
          ownerId: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await logActivity(isHoliday ? 'Menambah tanggal libur' : 'Menambah agenda', 'Kalender Akademik', payload.title);
        showToast(isHoliday ? 'Tanggal libur berhasil ditambahkan.' : 'Agenda baru berhasil disimpan.', 'sukses');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await deleteDoc(doc(db, 'events', deleting.id));
      await logActivity('Menghapus agenda', 'Kalender Akademik', deleting.title);
      showToast('Agenda dihapus.', 'sukses');
      setDeleting(null);
      await loadData();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    }
  };

  const handleExportPdf = async () => {
    const savedSettings = loadSavedPdfSettings(activeYear?.label || '2026/2027');
    const sourceList = filteredEvents;
    await generateProfessionalPdf({
      title: `Kalender Akademik — TP ${activeYear?.label || '2026/2027'}`,
      subtitle: `${activeSemester?.name || 'Semester 1'} · ${counts.libur} Tanggal Libur · ${counts.asesmen} Asesmen & Ujian · ${counts.program} Program Lainnya`,
      bodyText:
        'Keterangan Warna Tabel: Merah Muda = Tanggal Libur / Cuti Bersama · Kuning Muda = Asesmen & Ujian · Warna Lembut Lainnya = Program Kerja, Kurikulum, Rapat, Supervisi, Pelatihan, dan Kegiatan Murid.',
      settings: {
        ...savedSettings,
        orientation: 'landscape',
        academicYearLabel: activeYear?.label || '2026/2027',
      },
      tables: [
        {
          title: 'Daftar Agenda & Tanggal Libur Akademik',
          headers: ['Tanggal', 'Waktu', 'Agenda / Keterangan', 'Kategori', 'Lokasi', 'Penanggung Jawab', 'Status'],
          rows: sourceList.map((ev) => {
            const isHol = isHolidayCategory(ev.category);
            return [
              formatEventDateRange(ev),
              isHol ? 'Libur Penuh' : `${ev.startTime || '-'} – ${ev.endTime || '-'}`,
              ev.title,
              ev.category,
              isHol ? '-' : ev.location || '-',
              ev.picName || '-',
              EVENT_STATUS_LABELS[ev.status] || ev.status,
            ];
          }),
          rowStyles: sourceList.map((ev) => {
            const st = getEventColorStyle(ev.category);
            return { fillColor: st.pdfRowFill, textColor: st.pdfTextColor };
          }),
        },
      ],
    });
    showToast('Kalender berwarna berhasil diekspor menjadi PDF.', 'sukses');
  };

  const [yNum, mNum] = monthCursor.split('-').map(Number);
  const firstDay = new Date(yNum, mNum - 1, 1);
  const daysInMonth = new Date(yNum, mNum, 0).getDate();
  const startWeekday = (firstDay.getDay() + 6) % 7; // Senin = 0, Minggu = 6
  const todayISO = getTodayISO();

  const shiftMonth = (delta: number) => {
    const next = new Date(yNum, mNum - 1 + delta, 1);
    setMonthCursor(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`);
  };

  const modalCategoryOptions: string[] =
    formType === 'libur'
      ? [...HOLIDAY_CATEGORIES]
      : formType === 'asesmen'
      ? [...ASSESSMENT_CATEGORIES]
      : [...PROGRAM_CATEGORIES];

  // Tambahkan kategori lama jika sedang mengedit entri kategori kustom
  if (form.category && !modalCategoryOptions.includes(form.category) && !ALL_EVENT_CATEGORIES.includes(form.category)) {
    modalCategoryOptions.push(form.category);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Kalender Akademik"
        subtitle={`Penjadwalan kegiatan, asesmen, dan tanggal libur untuk Tahun Pelajaran ${activeYear?.label || '2026/2027'} · ${activeSemester?.name || 'Semester 1'}`}
        actions={
          <>
            <button type="button" onClick={handleExportPdf} disabled={filteredEvents.length === 0} className={btnSecondaryCls}>
              <Download className="w-4 h-4" />
              Cetak PDF
            </button>
            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={() => openCreate('libur')}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-sm font-semibold rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <CalendarOff className="w-4 h-4" />
                  Tambah Tanggal Libur
                </button>
                <button type="button" onClick={() => openCreate('program')} className={btnPrimaryCls}>
                  <Plus className="w-4 h-4" />
                  Tambah Agenda
                </button>
              </>
            )}
          </>
        }
      />

      {/* Legend & Interactive Group Filter */}
      <div className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'semua', label: 'Semua', count: counts.semua, dot: 'bg-slate-400', activeCls: 'bg-[#0B1F3A] text-white border-[#0B1F3A] dark:bg-slate-100 dark:text-[#0B1F3A] dark:border-slate-100' },
                { id: 'libur', label: 'Tanggal Libur', count: counts.libur, dot: 'bg-red-600', activeCls: 'bg-red-600 text-white border-red-600' },
                { id: 'asesmen', label: 'Asesmen & Ujian', count: counts.asesmen, dot: 'bg-amber-500', activeCls: 'bg-amber-500 text-[#061224] border-amber-500' },
                { id: 'program', label: 'Program Lainnya', count: counts.program, dot: 'bg-emerald-600', activeCls: 'bg-emerald-700 text-white border-emerald-700' },
              ] as const
            ).map((item) => {
              const active = groupFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setGroupFilter(item.id)}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? item.activeCls
                      : 'bg-slate-50 dark:bg-[#0B172A] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${active ? 'bg-current opacity-85' : item.dot}`} />
                  {item.label}
                  <span className={`tabular-nums text-[11px] ${active ? 'opacity-90' : 'text-slate-500 dark:text-slate-400'}`}>
                    ({item.count})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="inline-flex p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
            {(
              [
                { id: 'bulanan', label: 'Kalender Bulanan' },
                { id: 'daftar', label: 'Daftar Agenda' },
                { id: 'tahunan', label: 'Ringkasan Tahunan' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setViewMode(t.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  viewMode === t.id
                    ? 'bg-white dark:bg-[#0B1F3A] text-[#0B1F3A] dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Sub-legend warna kategori */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400">
          <span className="font-semibold text-slate-700 dark:text-slate-300">Keterangan warna:</span>
          {[
            { label: 'Libur / Cuti Bersama', dot: 'bg-red-600' },
            { label: 'Asesmen & Ujian', dot: 'bg-amber-500' },
            { label: 'Rapat Akademik', dot: 'bg-[#0B1F3A] dark:bg-sky-400' },
            { label: 'Kurikulum', dot: 'bg-teal-600' },
            { label: 'Supervisi Guru', dot: 'bg-indigo-600' },
            { label: 'Kegiatan Murid', dot: 'bg-emerald-600' },
            { label: 'Pelatihan', dot: 'bg-sky-600' },
            { label: 'Lainnya', dot: 'bg-slate-500' },
          ].map((lg) => (
            <span key={lg.label} className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${lg.dot}`} />
              {lg.label}
            </span>
          ))}
        </div>
      </div>

      {/* Month Navigator */}
      {viewMode === 'bulanan' && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#0B1F3A] dark:text-white">
            <button type="button" onClick={() => shiftMonth(-1)} className={btnSecondaryCls} aria-label="Bulan sebelumnya">
              <ChevronLeft className="w-4 h-4" />
              Sebelumnya
            </button>
            <span className="px-3 min-w-[160px] text-center text-base font-bold">
              {MONTH_NAMES[mNum - 1]} {yNum}
            </span>
            <button type="button" onClick={() => shiftMonth(1)} className={btnSecondaryCls} aria-label="Bulan berikutnya">
              Berikutnya
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setMonthCursor(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);
              }}
              className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
            >
              Bulan Ini
            </button>
            {canEdit && (
              <span className="hidden sm:inline">Klik tanggal mana saja untuk menambah agenda atau libur.</span>
            )}
          </div>
        </div>
      )}

      {loading ? (
        <LoadingRows count={4} />
      ) : viewMode === 'daftar' ? (
        filteredEvents.length === 0 ? (
          <EmptyState
            icon={<CalendarIcon className="w-5 h-5" />}
            title={groupFilter === 'semua' ? 'Belum ada agenda akademik' : 'Tidak ada agenda pada filter ini'}
            description="Tambahkan tanggal libur, jadwal asesmen, rapat, supervisi guru, atau kegiatan sekolah lainnya pada Tahun Pelajaran aktif."
            action={
              canEdit && (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => openCreate('libur')}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 hover:bg-red-100 cursor-pointer"
                  >
                    <CalendarOff className="w-4 h-4" />
                    Tambah Tanggal Libur
                  </button>
                  <button type="button" onClick={() => openCreate('program')} className={btnPrimaryCls}>
                    <Plus className="w-4 h-4" />
                    Tambah Agenda Pertama
                  </button>
                </div>
              )
            }
          />
        ) : (
          <div className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-[#0B172A] text-left text-xs text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-semibold">Tanggal & Waktu</th>
                  <th className="px-4 py-3 font-semibold">Agenda / Keterangan</th>
                  <th className="px-4 py-3 font-semibold">Kategori</th>
                  <th className="px-4 py-3 font-semibold">Lokasi</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  {canEdit && <th className="px-4 py-3 font-semibold text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredEvents.map((ev) => {
                  const style = getEventColorStyle(ev.category);
                  const isHol = style.group === 'libur';
                  const hasMultiDay = getEffectiveEndDate(ev) > ev.date;
                  return (
                    <tr
                      key={ev.id}
                      className={`${style.rowBgCls} hover:brightness-[0.98] dark:hover:brightness-110 transition-all`}
                    >
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                        <div className={`font-medium ${isHol ? 'text-red-700 dark:text-red-300' : 'text-[#0B1F3A] dark:text-white'}`}>
                          {formatEventDateRange(ev)}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {isHol ? 'Libur penuh' : `${ev.startTime || '-'} – ${ev.endTime || '-'}`}
                          {hasMultiDay ? ' · Beberapa hari' : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${style.dotCls}`} />
                          <span className="font-semibold text-[#0B1F3A] dark:text-white">{ev.title}</span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 pl-4.5">
                          {isHol ? (ev.description || 'Tidak ada kegiatan belajar mengajar') : `${ev.picName || 'Tanpa PJ'}${ev.programId ? ' · Terhubung Program Kerja' : ''}`}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold ${style.chipCls}`}>
                          {ev.category}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">{isHol ? '-' : ev.location || '-'}</td>
                      <td className="px-4 py-3">
                        <StatusText
                          label={EVENT_STATUS_LABELS[ev.status] || ev.status}
                          tone={ev.status === 'selesai' ? 'green' : ev.status === 'berjalan' ? 'navy' : ev.status === 'ditunda' ? 'amber' : 'neutral'}
                        />
                      </td>
                      {canEdit && (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button type="button" onClick={() => openEdit(ev)} className="p-1.5 text-slate-500 hover:text-[#0B1F3A] dark:hover:text-white cursor-pointer" aria-label="Ubah agenda">
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button type="button" onClick={() => setDeleting(ev)} className="p-1.5 text-slate-500 hover:text-red-600 cursor-pointer" aria-label="Hapus agenda">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : viewMode === 'bulanan' ? (
        <div className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <div className="min-w-[680px]">
            <div className="grid grid-cols-7 bg-slate-50 dark:bg-[#0B172A] border-b border-slate-200 dark:border-slate-800 text-xs font-semibold">
              {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((d, i) => (
                <div
                  key={d}
                  className={`py-2.5 text-center ${
                    i === 6 ? 'text-red-600 dark:text-red-400' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800">
              {Array.from({ length: startWeekday }).map((_, i) => (
                <div key={`pad-${i}`} className="min-h-[104px] bg-slate-50/50 dark:bg-slate-900/30" />
              ))}
              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const day = idx + 1;
                const iso = `${yNum}-${String(mNum).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                const colIdx = (startWeekday + idx) % 7;
                const isSunday = colIdx === 6;
                const isToday = iso === todayISO;
                const dayEvents = filteredEvents.filter((e) => isEventOnDate(e, iso));
                const allDayEvents = events.filter((e) => isEventOnDate(e, iso));
                const hasHoliday = allDayEvents.some((e) => getEventGroup(e.category) === 'libur');
                const hasAssessment = !hasHoliday && allDayEvents.some((e) => getEventGroup(e.category) === 'asesmen');

                const cellBg = hasHoliday || isSunday
                  ? 'bg-red-50/70 dark:bg-red-950/25'
                  : hasAssessment
                  ? 'bg-amber-50/45 dark:bg-amber-950/15'
                  : 'bg-white dark:bg-[#0E1E36]';

                return (
                  <div
                    key={iso}
                    onClick={() => {
                      if (canEdit) openCreate(isSunday ? 'libur' : 'program', iso);
                    }}
                    className={`min-h-[104px] p-2 transition-colors ${cellBg} ${
                      canEdit ? 'cursor-pointer hover:bg-slate-100/70 dark:hover:bg-slate-800/40' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold tabular-nums ${
                          isToday
                            ? 'bg-[#0B1F3A] text-white dark:bg-[#C99A2E] dark:text-[#061224]'
                            : hasHoliday || isSunday
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {day}
                      </span>
                      {hasHoliday && (
                        <span className="text-[9px] font-bold uppercase tracking-wide text-red-600 dark:text-red-400">
                          Libur
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 space-y-1">
                      {dayEvents.map((ev) => {
                        const style = getEventColorStyle(ev.category);
                        return (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEdit(ev);
                            }}
                            title={`${ev.category}: ${ev.title} (${formatEventDateRange(ev)})`}
                            className={`w-full text-left px-1.5 py-0.5 rounded text-[11px] font-medium truncate cursor-pointer flex items-center gap-1 transition-colors ${style.chipCls}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dotCls}`} />
                            <span className="truncate">{ev.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {MONTH_NAMES.map((mName, idx) => {
            const month1Based = idx + 1;
            const list = filteredEvents.filter((ev) => isEventInMonth(ev, yNum, month1Based) || isEventInMonthOnly(ev, month1Based));
            const holCount = list.filter((ev) => getEventGroup(ev.category) === 'libur').length;
            const asesCount = list.filter((ev) => getEventGroup(ev.category) === 'asesmen').length;
            const progCount = list.filter((ev) => getEventGroup(ev.category) === 'program').length;
            return (
              <div
                key={mName}
                className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between hover:border-[#0B1F3A]/40 dark:hover:border-[#C99A2E]/50 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMonthCursor(`${yNum}-${String(month1Based).padStart(2, '0')}`);
                        setViewMode('bulanan');
                      }}
                      className="text-sm font-bold text-[#0B1F3A] dark:text-white hover:text-[#C99A2E] transition-colors cursor-pointer"
                    >
                      {mName}
                    </button>
                    <span className="text-xs text-slate-500 tabular-nums">{list.length} item</span>
                  </div>
                  {(holCount > 0 || asesCount > 0 || progCount > 0) && (
                    <div className="mt-2 flex flex-wrap items-center gap-2.5 text-[10px] font-semibold">
                      {holCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-300 tabular-nums">
                          <span className="w-2 h-2 rounded-full bg-red-600" />
                          {holCount} libur
                        </span>
                      )}
                      {asesCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300 tabular-nums">
                          <span className="w-2 h-2 rounded-full bg-amber-500" />
                          {asesCount} asesmen
                        </span>
                      )}
                      {progCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-emerald-800 dark:text-emerald-300 tabular-nums">
                          <span className="w-2 h-2 rounded-full bg-emerald-600" />
                          {progCount} program
                        </span>
                      )}
                    </div>
                  )}
                  {list.length === 0 ? (
                    <p className="mt-3 text-xs text-slate-400">Tidak ada agenda.</p>
                  ) : (
                    <ul className="mt-2.5 space-y-1.5">
                      {list.slice(0, 5).map((ev) => {
                        const style = getEventColorStyle(ev.category);
                        return (
                          <li key={ev.id}>
                            <button
                              type="button"
                              onClick={() => openEdit(ev)}
                              className="w-full text-left text-xs text-slate-700 dark:text-slate-300 truncate flex items-center gap-1.5 hover:text-[#0B1F3A] dark:hover:text-white cursor-pointer"
                            >
                              <span className={`w-2 h-2 rounded-full shrink-0 ${style.dotCls}`} />
                              <span className="font-mono text-slate-500 text-[11px] tabular-nums">{ev.date.slice(8, 10)}</span>
                              <span className="truncate">{ev.title}</span>
                            </button>
                          </li>
                        );
                      })}
                      {list.length > 5 && (
                        <li className="text-[11px] text-slate-400 pl-3.5">+{list.length - 5} agenda lainnya</li>
                      )}
                    </ul>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMonthCursor(`${yNum}-${String(month1Based).padStart(2, '0')}`);
                    setViewMode('bulanan');
                  }}
                  className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] font-semibold text-[#0B1F3A] dark:text-[#DFB54D] hover:underline text-left cursor-pointer"
                >
                  Lihat bulan {mName} →
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Event / Holiday Form Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editing
            ? formType === 'libur'
              ? 'Ubah Tanggal Libur'
              : 'Ubah Agenda Akademik'
            : formType === 'libur'
            ? 'Tambah Tanggal Libur'
            : formType === 'asesmen'
            ? 'Tambah Jadwal Asesmen & Ujian'
            : 'Tambah Agenda Baru'
        }
        subtitle="Pilih jenis jadwal agar warna penanda pada kalender otomatis berbeda."
      >
        <form onSubmit={handleSave} className="space-y-4">
          {/* Quick Type Selector */}
          <div>
            <label className={labelCls}>Jenis Jadwal</label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'libur', label: 'Tanggal Libur', dot: 'bg-red-600', activeCls: 'border-red-500 bg-red-50 text-red-800 dark:bg-red-950/60 dark:text-red-200 dark:border-red-600' },
                  { id: 'asesmen', label: 'Asesmen & Ujian', dot: 'bg-amber-500', activeCls: 'border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-600' },
                  { id: 'program', label: 'Program Lainnya', dot: 'bg-emerald-600', activeCls: 'border-[#0B1F3A] bg-[#0B1F3A]/5 text-[#0B1F3A] dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-500' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSwitchFormType(opt.id)}
                  className={`flex items-center justify-center gap-2 px-2.5 py-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                    formType === opt.id
                      ? opt.activeCls
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B172A] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${opt.dot}`} />
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className={labelCls}>
              {formType === 'libur' ? 'Nama Hari Libur / Keterangan *' : 'Judul Agenda *'}
            </label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className={inputCls}
              placeholder={
                formType === 'libur'
                  ? 'Contoh: Libur Semester Ganjil / Hari Kemerdekaan RI'
                  : formType === 'asesmen'
                  ? 'Contoh: Sumatif Tengah Semester (STS) Ganjil'
                  : 'Contoh: Rapat Koordinasi Kurikulum'
              }
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Tanggal Mulai *</label>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Tanggal Selesai (Opsional)</label>
              <input
                type="date"
                min={form.date}
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className={inputCls}
              />
              <p className="mt-1 text-[11px] text-slate-500">Kosongkan bila hanya 1 hari.</p>
            </div>
          </div>

          {formType !== 'libur' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Waktu Mulai</label>
                <input
                  type="time"
                  value={form.startTime}
                  onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Waktu Selesai</label>
                <input
                  type="time"
                  value={form.endTime}
                  onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                  className={inputCls}
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Kategori</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className={inputCls}
              >
                {modalCategoryOptions.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as CalendarEvent['status'] })}
                className={inputCls}
              >
                {Object.entries(EVENT_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
          </div>

          {formType !== 'libur' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Lokasi</label>
                  <input
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    className={inputCls}
                    placeholder="Contoh: Ruang Guru / Aula"
                  />
                </div>
                <div>
                  <label className={labelCls}>Penanggung Jawab</label>
                  <input
                    value={form.picName}
                    onChange={(e) => setForm({ ...form, picName: e.target.value })}
                    className={inputCls}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Pengulangan</label>
                  <select
                    value={form.recurrence}
                    onChange={(e) =>
                      setForm({ ...form, recurrence: e.target.value as NonNullable<CalendarEvent['recurrence']> })
                    }
                    className={inputCls}
                  >
                    <option value="tidak">Tidak berulang</option>
                    <option value="mingguan">Mingguan</option>
                    <option value="bulanan">Bulanan</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Hubungkan dengan Program Kerja</label>
                  <select
                    value={form.programId}
                    onChange={(e) => setForm({ ...form, programId: e.target.value })}
                    className={inputCls}
                  >
                    <option value="">Tidak dihubungkan</option>
                    {programs.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}

          <div>
            <label className={labelCls}>
              {formType === 'libur' ? 'Catatan Tambahan (misal: dasar SK / edaran)' : 'Deskripsi / Peserta'}
            </label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className={inputCls}
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryCls}>
              Batal
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Menyimpan...' : formType === 'libur' ? 'Simpan Tanggal Libur' : 'Simpan Agenda'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Hapus Agenda"
        message={`Hapus "${deleting?.title}" dari kalender akademik?`}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
