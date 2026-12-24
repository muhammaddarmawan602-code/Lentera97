import React, { useEffect, useState, useCallback } from 'react';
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
import { Calendar as CalendarIcon, Download, Edit2, Plus, Trash2 } from 'lucide-react';
import { db, generateDocId, parseFriendlyError } from '../../lib/firebase';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { AcademicProgram, CalendarEvent } from '../../types/academic';
import { formatTanggalID, getTodayISO } from '../../lib/format';
import { DEFAULT_PDF_SETTINGS, generateProfessionalPdf } from '../../lib/pdfGenerator';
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

const EVENT_CATEGORIES = ['Rapat Akademik', 'Asesmen & Ujian', 'Kurikulum', 'Supervisi Guru', 'Kegiatan Murid', 'Pelatihan', 'Lainnya'];
const EVENT_STATUS_LABELS: Record<string, string> = {
  direncanakan: 'Direncanakan',
  berjalan: 'Berjalan',
  selesai: 'Selesai',
  ditunda: 'Ditunda',
};

export function CalendarView() {
  const { firebaseUser, activeYearId, activeSemesterId, activeYear, activeSemester, canEdit, showToast, logActivity } =
    useWorkspace();

  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [programs, setPrograms] = useState<AcademicProgram[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'bulanan' | 'daftar' | 'tahunan'>('daftar');
  const [monthCursor, setMonthCursor] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const [deleting, setDeleting] = useState<CalendarEvent | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    title: '',
    description: '',
    date: getTodayISO(),
    startTime: '08:00',
    endTime: '10:00',
    location: '',
    picName: '',
    participants: '',
    category: EVENT_CATEGORIES[0],
    status: 'direncanakan' as CalendarEvent['status'],
    recurrence: 'tidak' as NonNullable<CalendarEvent['recurrence']>,
    programId: '',
  });

  const loadData = useCallback(async () => {
    if (!activeYearId) return;
    setLoading(true);
    try {
      const [eSnap, pSnap] = await Promise.all([
        getDocs(query(collection(db, 'events'), where('academicYearId', '==', activeYearId), limit(150))),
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

  const openCreate = () => {
    setEditing(null);
    setForm({
      title: '',
      description: '',
      date: getTodayISO(),
      startTime: '08:00',
      endTime: '10:00',
      location: '',
      picName: '',
      participants: '',
      category: EVENT_CATEGORIES[0],
      status: 'direncanakan',
      recurrence: 'tidak',
      programId: '',
    });
    setModalOpen(true);
  };

  const openEdit = (ev: CalendarEvent) => {
    setEditing(ev);
    setForm({
      title: ev.title,
      description: ev.description || '',
      date: ev.date,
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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !form.title.trim()) return;
    setSaving(true);
    try {
      const payload = {
        title: form.title.trim().slice(0, 200),
        description: form.description.trim().slice(0, 2000),
        date: form.date,
        startTime: form.startTime,
        endTime: form.endTime,
        location: form.location.trim().slice(0, 200),
        picName: form.picName.trim().slice(0, 120),
        participants: form.participants.trim().slice(0, 500),
        category: form.category,
        status: form.status,
        recurrence: form.recurrence,
        programId: form.programId,
      };

      if (editing) {
        await updateDoc(doc(db, 'events', editing.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        await logActivity('Memperbarui agenda', 'Kalender Akademik', payload.title);
        showToast('Agenda diperbarui.', 'sukses');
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
        await logActivity('Menambah agenda', 'Kalender Akademik', payload.title);
        showToast('Agenda baru berhasil disimpan.', 'sukses');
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
    await generateProfessionalPdf({
      title: `Kalender Akademik — TP ${activeYear?.label || '2026/2027'}`,
      subtitle: `${activeSemester?.name || 'Semester 1'} · Total ${events.length} agenda tercatat`,
      settings: {
        ...DEFAULT_PDF_SETTINGS,
        orientation: 'landscape',
        academicYearLabel: activeYear?.label || '2026/2027',
      },
      tables: [
        {
          title: 'Daftar Agenda Akademik',
          headers: ['Tanggal', 'Waktu', 'Agenda', 'Kategori', 'Lokasi', 'Penanggung Jawab', 'Status'],
          rows: events.map((ev) => [
            formatTanggalID(ev.date),
            `${ev.startTime || '-'} - ${ev.endTime || '-'}`,
            ev.title,
            ev.category,
            ev.location || '-',
            ev.picName || '-',
            EVENT_STATUS_LABELS[ev.status] || ev.status,
          ]),
        },
      ],
    });
    showToast('Kalender berhasil diekspor menjadi PDF.', 'sukses');
  };

  const [yNum, mNum] = monthCursor.split('-').map(Number);
  const firstDay = new Date(yNum, mNum - 1, 1);
  const daysInMonth = new Date(yNum, mNum, 0).getDate();
  const startWeekday = (firstDay.getDay() + 6) % 7; // Monday = 0
  const monthNames = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

  const shiftMonth = (delta: number) => {
    const next = new Date(yNum, mNum - 1 + delta, 1);
    setMonthCursor(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kalender Akademik"
        subtitle={`Penjadwalan kegiatan akademik untuk Tahun Pelajaran ${activeYear?.label || '2026/2027'} · ${activeSemester?.name || 'Semester 1'}`}
        actions={
          <>
            <button type="button" onClick={handleExportPdf} disabled={events.length === 0} className={btnSecondaryCls}>
              <Download className="w-4 h-4" />
              Cetak PDF
            </button>
            {canEdit && (
              <button type="button" onClick={openCreate} className={btnPrimaryCls}>
                <Plus className="w-4 h-4" />
                Tambah Agenda
              </button>
            )}
          </>
        }
      />

      {/* View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
          {([
            { id: 'daftar', label: 'Daftar Agenda' },
            { id: 'bulanan', label: 'Kalender Bulanan' },
            { id: 'tahunan', label: 'Ringkasan Tahunan' },
          ] as const).map((t) => (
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

        {viewMode === 'bulanan' && (
          <div className="flex items-center gap-2 text-sm font-semibold text-[#0B1F3A] dark:text-white">
            <button type="button" onClick={() => shiftMonth(-1)} className={btnSecondaryCls}>
              Sebelumnya
            </button>
            <span className="px-2 min-w-[140px] text-center">
              {monthNames[mNum - 1]} {yNum}
            </span>
            <button type="button" onClick={() => shiftMonth(1)} className={btnSecondaryCls}>
              Berikutnya
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <LoadingRows count={4} />
      ) : events.length === 0 && viewMode === 'daftar' ? (
        <EmptyState
          icon={<CalendarIcon className="w-5 h-5" />}
          title="Belum ada agenda akademik"
          description="Tambahkan jadwal rapat, asesmen, supervisi guru, atau kegiatan sekolah pada Tahun Pelajaran aktif ini."
          action={
            canEdit && (
              <button type="button" onClick={openCreate} className={btnPrimaryCls}>
                <Plus className="w-4 h-4" />
                Tambah Agenda Pertama
              </button>
            )
          }
        />
      ) : viewMode === 'daftar' ? (
        <div className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-[#0B172A] text-left text-xs text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3 font-semibold">Tanggal & Waktu</th>
                <th className="px-4 py-3 font-semibold">Agenda</th>
                <th className="px-4 py-3 font-semibold">Kategori</th>
                <th className="px-4 py-3 font-semibold">Lokasi</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                {canEdit && <th className="px-4 py-3 font-semibold text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {events.map((ev) => (
                <tr key={ev.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                    <div className="font-medium text-[#0B1F3A] dark:text-white">{formatTanggalID(ev.date)}</div>
                    <div className="text-xs text-slate-500">{ev.startTime || '-'} – {ev.endTime || '-'}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-[#0B1F3A] dark:text-white">{ev.title}</div>
                    <div className="text-xs text-slate-500">{ev.picName || 'Tanpa PJ'}{ev.programId ? ` · Terhubung Program Kerja` : ''}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">{ev.category}</td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">{ev.location || '-'}</td>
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
              ))}
            </tbody>
          </table>
        </div>
      ) : viewMode === 'bulanan' ? (
        <div className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="grid grid-cols-7 bg-slate-50 dark:bg-[#0B172A] border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-400">
            {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((d) => (
              <div key={d} className="py-2.5 text-center">{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800">
            {Array.from({ length: startWeekday }).map((_, i) => (
              <div key={`pad-${i}`} className="min-h-[96px] bg-slate-50/50 dark:bg-slate-900/30" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const iso = `${yNum}-${String(mNum).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const dayEvents = events.filter((e) => e.date === iso);
              return (
                <div key={iso} className="min-h-[96px] p-2">
                  <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">{day}</div>
                  <div className="mt-1 space-y-1">
                    {dayEvents.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => openEdit(ev)}
                        className="w-full text-left px-1.5 py-0.5 rounded bg-[#0B1F3A]/10 dark:bg-[#C99A2E]/20 text-[#0B1F3A] dark:text-[#DFB54D] text-[11px] font-medium truncate cursor-pointer hover:opacity-80"
                      >
                        {ev.title}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {monthNames.map((mName, idx) => {
            const monthKey = `-${String(idx + 1).padStart(2, '0')}-`;
            const list = events.filter((ev) => ev.date.includes(monthKey));
            return (
              <div key={mName} className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                  <span className="text-sm font-bold text-[#0B1F3A] dark:text-white">{mName}</span>
                  <span className="text-xs text-slate-500 tabular-nums">{list.length} agenda</span>
                </div>
                {list.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-400">Tidak ada agenda.</p>
                ) : (
                  <ul className="mt-2 space-y-1.5">
                    {list.slice(0, 4).map((ev) => (
                      <li key={ev.id} className="text-xs text-slate-700 dark:text-slate-300 truncate">
                        <span className="font-mono text-slate-500 mr-1.5">{ev.date.slice(8, 10)}</span>
                        {ev.title}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Event Form Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Ubah Agenda Akademik' : 'Tambah Agenda Baru'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className={labelCls}>Judul Agenda *</label>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputCls} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelCls}>Tanggal *</label>
              <input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Mulai</label>
              <input type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Selesai</label>
              <input type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} className={inputCls} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Kategori</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={inputCls}>
                {EVENT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as CalendarEvent['status'] })} className={inputCls}>
                {Object.entries(EVENT_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Lokasi</label>
              <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className={inputCls} placeholder="Contoh: Ruang Guru / Aula" />
            </div>
            <div>
              <label className={labelCls}>Penanggung Jawab</label>
              <input value={form.picName} onChange={(e) => setForm({ ...form, picName: e.target.value })} className={inputCls} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Pengulangan</label>
              <select value={form.recurrence} onChange={(e) => setForm({ ...form, recurrence: e.target.value as NonNullable<CalendarEvent['recurrence']> })} className={inputCls}>
                <option value="tidak">Tidak berulang</option>
                <option value="mingguan">Mingguan</option>
                <option value="bulanan">Bulanan</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Hubungkan dengan Program Kerja</label>
              <select value={form.programId} onChange={(e) => setForm({ ...form, programId: e.target.value })} className={inputCls}>
                <option value="">Tidak dihubungkan</option>
                {programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className={labelCls}>Deskripsi / Peserta</label>
            <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputCls} />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryCls}>Batal</button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>{saving ? 'Menyimpan...' : 'Simpan Agenda'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Hapus Agenda"
        message={`Hapus agenda "${deleting?.title}" dari kalender akademik?`}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
