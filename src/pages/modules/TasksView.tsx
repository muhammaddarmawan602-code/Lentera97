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
import { CheckSquare, Edit2, Plus, Trash2 } from 'lucide-react';
import { db, generateDocId, parseFriendlyError } from '../../lib/firebase';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { AcademicProgram, AcademicTask } from '../../types/academic';
import { formatTanggalID, getTodayISO, TASK_PRIORITY_LABELS, TASK_STATUS_LABELS } from '../../lib/format';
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

export function TasksView() {
  const { firebaseUser, profile, activeYearId, activeSemesterId, canEdit, showToast, logActivity } = useWorkspace();
  const [tasks, setTasks] = useState<AcademicTask[]>([]);
  const [programs, setPrograms] = useState<AcademicProgram[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterTab, setFilterTab] = useState<string>('semua');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AcademicTask | null>(null);
  const [deleting, setDeleting] = useState<AcademicTask | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    title: '',
    description: '',
    assigneeName: '',
    assigneeEmail: '',
    startDate: getTodayISO(),
    dueDate: getTodayISO(),
    priority: 'sedang' as AcademicTask['priority'],
    status: 'belum' as AcademicTask['status'],
    programId: '',
    notes: '',
  });

  const loadData = useCallback(async () => {
    if (!activeYearId) return;
    setLoading(true);
    try {
      const [tSnap, pSnap] = await Promise.all([
        getDocs(query(collection(db, 'tasks'), where('academicYearId', '==', activeYearId), limit(150))),
        getDocs(query(collection(db, 'programs'), where('academicYearId', '==', activeYearId), limit(60))),
      ]);
      const rows = tSnap.docs.map((d) => ({ id: d.id, ...d.data() } as AcademicTask));
      rows.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      setTasks(rows);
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
      assigneeName: profile?.displayName || '',
      assigneeEmail: profile?.email || '',
      startDate: getTodayISO(),
      dueDate: getTodayISO(),
      priority: 'sedang',
      status: 'belum',
      programId: '',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (t: AcademicTask) => {
    setEditing(t);
    setForm({
      title: t.title,
      description: t.description || '',
      assigneeName: t.assigneeName || '',
      assigneeEmail: t.assigneeEmail || '',
      startDate: t.startDate || getTodayISO(),
      dueDate: t.dueDate,
      priority: t.priority,
      status: t.status,
      programId: t.programId || '',
      notes: t.notes || '',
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
        assigneeName: form.assigneeName.trim().slice(0, 120),
        assigneeEmail: form.assigneeEmail.trim().slice(0, 200),
        assignerName: profile?.displayName || 'Wakasek Akademik',
        startDate: form.startDate,
        dueDate: form.dueDate,
        priority: form.priority,
        status: form.status,
        programId: form.programId,
        notes: form.notes.trim().slice(0, 2000),
      };

      if (editing) {
        await updateDoc(doc(db, 'tasks', editing.id), { ...payload, updatedAt: serverTimestamp() });
        await logActivity('Memperbarui tugas', 'Tugas & Tindak Lanjut', payload.title);
        showToast('Tugas diperbarui.', 'sukses');
      } else {
        const id = generateDocId('tsk');
        await setDoc(doc(db, 'tasks', id), {
          ...payload,
          academicYearId: activeYearId,
          semesterId: activeSemesterId,
          ownerId: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await logActivity('Menambah tugas', 'Tugas & Tindak Lanjut', payload.title);
        showToast('Tugas baru berhasil disimpan.', 'sukses');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (t: AcademicTask, status: AcademicTask['status']) => {
    try {
      await updateDoc(doc(db, 'tasks', t.id), { status, updatedAt: serverTimestamp() });
      setTasks((prev) => prev.map((x) => (x.id === t.id ? { ...x, status } : x)));
      showToast('Status tugas diperbarui.', 'sukses');
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await deleteDoc(doc(db, 'tasks', deleting.id));
      await logActivity('Menghapus tugas', 'Tugas & Tindak Lanjut', deleting.title);
      showToast('Tugas dihapus.', 'sukses');
      setDeleting(null);
      await loadData();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    }
  };

  const today = getTodayISO();
  const filtered = tasks.filter((t) => {
    if (filterTab === 'semua') return true;
    if (filterTab === 'saya') return t.assigneeEmail === profile?.email || t.ownerId === firebaseUser?.uid;
    if (filterTab === 'terlambat') return t.status !== 'selesai' && t.dueDate < today;
    return t.status === filterTab;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tugas dan Tindak Lanjut"
        subtitle="Pusat pembagian tugas, tenggat waktu, dan pengawalan tindak lanjut tim akademik."
        actions={
          canEdit && (
            <button type="button" onClick={openCreate} className={btnPrimaryCls}>
              <Plus className="w-4 h-4" />
              Tambah Tugas
            </button>
          )
        }
      />

      <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg w-fit">
        {[
          { id: 'semua', label: 'Semua' },
          { id: 'saya', label: 'Tugas Saya' },
          { id: 'belum', label: 'Belum Dikerjakan' },
          { id: 'dikerjakan', label: 'Sedang Dikerjakan' },
          { id: 'pemeriksaan', label: 'Pemeriksaan' },
          { id: 'selesai', label: 'Selesai' },
          { id: 'terlambat', label: 'Terlambat' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterTab(tab.id)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
              filterTab === tab.id
                ? 'bg-white dark:bg-[#0B1F3A] text-[#0B1F3A] dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingRows count={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="w-5 h-5" />}
          title="Tidak ada tugas pada tampilan ini"
          description="Tambahkan tugas atau tindak lanjut baru dan hubungkan ke Program Kerja terkait."
          action={
            canEdit && (
              <button type="button" onClick={openCreate} className={btnPrimaryCls}>
                <Plus className="w-4 h-4" />
                Buat Tugas Pertama
              </button>
            )
          }
        />
      ) : (
        <div className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-[#0B172A] text-left text-xs text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3 font-semibold">Nama Tugas</th>
                <th className="px-4 py-3 font-semibold">Penanggung Jawab</th>
                <th className="px-4 py-3 font-semibold">Tenggat</th>
                <th className="px-4 py-3 font-semibold">Prioritas</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                {canEdit && <th className="px-4 py-3 font-semibold text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((t) => {
                const isLate = t.status !== 'selesai' && t.dueDate < today;
                return (
                  <tr key={t.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#0B1F3A] dark:text-white">{t.title}</div>
                      {t.description && <div className="text-xs text-slate-500 line-clamp-1">{t.description}</div>}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">{t.assigneeName || '-'}</td>
                    <td className="px-4 py-3 text-xs tabular-nums whitespace-nowrap">
                      <span className={isLate ? 'text-red-700 dark:text-red-400 font-semibold' : 'text-slate-700 dark:text-slate-300'}>
                        {formatTanggalID(t.dueDate)}{isLate ? ' (Terlambat)' : ''}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusText
                        label={TASK_PRIORITY_LABELS[t.priority]}
                        tone={t.priority === 'mendesak' ? 'red' : t.priority === 'tinggi' ? 'amber' : 'neutral'}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <select
                        aria-label="Ubah status tugas"
                        value={t.status}
                        onChange={(e) => handleQuickStatus(t, e.target.value as AcademicTask['status'])}
                        className="text-xs px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-transparent cursor-pointer"
                      >
                        {Object.entries(TASK_STATUS_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>{v}</option>
                        ))}
                      </select>
                    </td>
                    {canEdit && (
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button type="button" onClick={() => openEdit(t)} className="p-1.5 text-slate-500 hover:text-[#0B1F3A] dark:hover:text-white cursor-pointer" aria-label="Ubah tugas">
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => setDeleting(t)} className="p-1.5 text-slate-500 hover:text-red-600 cursor-pointer" aria-label="Hapus tugas">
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
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Perbarui Tugas' : 'Tambah Tugas Baru'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className={labelCls}>Nama Tugas *</label>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputCls} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Penanggung Jawab</label>
              <input value={form.assigneeName} onChange={(e) => setForm({ ...form, assigneeName: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Email Penanggung Jawab</label>
              <input type="email" value={form.assigneeEmail} onChange={(e) => setForm({ ...form, assigneeEmail: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Tanggal Mulai</label>
              <input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Tenggat *</label>
              <input type="date" required value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Prioritas</label>
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as AcademicTask['priority'] })} className={inputCls}>
                {Object.entries(TASK_PRIORITY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as AcademicTask['status'] })} className={inputCls}>
                {Object.entries(TASK_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className={labelCls}>Program Kerja Terkait</label>
            <select value={form.programId} onChange={(e) => setForm({ ...form, programId: e.target.value })} className={inputCls}>
              <option value="">Tidak dihubungkan</option>
              {programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label className={labelCls}>Deskripsi & Catatan</label>
            <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputCls} />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryCls}>Batal</button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>{saving ? 'Menyimpan...' : 'Simpan Tugas'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Hapus Tugas"
        message={`Hapus tugas "${deleting?.title}"?`}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
