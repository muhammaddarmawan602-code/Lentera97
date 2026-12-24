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
import { BookOpen, Download, Edit2, Plus, Trash2 } from 'lucide-react';
import { db, generateDocId, parseFriendlyError } from '../../lib/firebase';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { CurriculumItem, CurriculumItemType } from '../../types/academic';
import { CURRICULUM_TYPE_LABELS } from '../../lib/format';
import { exportRowsToExcel } from '../../lib/excelHelper';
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

export function CurriculumView() {
  const { firebaseUser, activeYearId, activeSemesterId, activeYear, canEdit, showToast, logActivity } = useWorkspace();
  const [items, setItems] = useState<CurriculumItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<string>('semua');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CurriculumItem | null>(null);
  const [deleting, setDeleting] = useState<CurriculumItem | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    itemType: 'ksp' as CurriculumItemType,
    title: '',
    code: '',
    gradeLevel: '',
    subjectName: '',
    teacherName: '',
    hoursPerWeek: 0,
    description: '',
    scope: 'tahunan' as CurriculumItem['scope'],
    status: 'aktif' as CurriculumItem['status'],
  });

  const loadData = useCallback(async () => {
    if (!activeYearId) return;
    setLoading(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'curriculum_items'), where('academicYearId', '==', activeYearId), limit(150))
      );
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() } as CurriculumItem));
      rows.sort((a, b) => a.title.localeCompare(b.title));
      setItems(rows);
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
      itemType: typeFilter !== 'semua' ? (typeFilter as CurriculumItemType) : 'ksp',
      title: '',
      code: '',
      gradeLevel: '',
      subjectName: '',
      teacherName: '',
      hoursPerWeek: 0,
      description: '',
      scope: 'tahunan',
      status: 'aktif',
    });
    setModalOpen(true);
  };

  const openEdit = (item: CurriculumItem) => {
    setEditing(item);
    setForm({
      itemType: item.itemType,
      title: item.title,
      code: item.code || '',
      gradeLevel: item.gradeLevel || '',
      subjectName: item.subjectName || '',
      teacherName: item.teacherName || '',
      hoursPerWeek: item.hoursPerWeek || 0,
      description: item.description || '',
      scope: item.scope,
      status: item.status,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !form.title.trim()) return;
    setSaving(true);
    try {
      const payload = {
        itemType: form.itemType,
        title: form.title.trim().slice(0, 200),
        code: form.code.trim().slice(0, 50),
        gradeLevel: form.gradeLevel.trim().slice(0, 40),
        subjectName: form.subjectName.trim().slice(0, 120),
        teacherName: form.teacherName.trim().slice(0, 120),
        hoursPerWeek: Number(form.hoursPerWeek) || 0,
        description: form.description.trim().slice(0, 3000),
        scope: form.scope,
        status: form.status,
      };
      if (editing) {
        await updateDoc(doc(db, 'curriculum_items', editing.id), { ...payload, updatedAt: serverTimestamp() });
        await logActivity('Memperbarui kurikulum', 'Pengelolaan Kurikulum', payload.title);
        showToast('Data kurikulum diperbarui.', 'sukses');
      } else {
        const id = generateDocId('cur');
        await setDoc(doc(db, 'curriculum_items', id), {
          ...payload,
          linkedFileIds: [],
          academicYearId: activeYearId,
          semesterId: activeSemesterId,
          ownerId: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await logActivity('Menambah kurikulum', 'Pengelolaan Kurikulum', payload.title);
        showToast('Data kurikulum tersimpan.', 'sukses');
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
      await deleteDoc(doc(db, 'curriculum_items', deleting.id));
      showToast('Data kurikulum dihapus.', 'sukses');
      setDeleting(null);
      await loadData();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    }
  };

  const handleExport = () => {
    exportRowsToExcel(
      items.map((it) => ({
        Jenis: CURRICULUM_TYPE_LABELS[it.itemType] || it.itemType,
        Kode: it.code || '',
        Judul: it.title,
        Jenjang: it.gradeLevel || '',
        'Mata Pelajaran': it.subjectName || '',
        Guru: it.teacherName || '',
        'JP/Minggu': it.hoursPerWeek || 0,
        Cakupan: it.scope,
        Status: it.status,
      })),
      'Kurikulum',
      `kurikulum-smpn97-${activeYear?.label?.replace('/', '-') || '2026'}.xlsx`
    );
    showToast('Data kurikulum diekspor ke Excel.', 'sukses');
  };

  const filtered = typeFilter === 'semua' ? items : items.filter((i) => i.itemType === typeFilter);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengelolaan Kurikulum"
        subtitle="Kelola KSP, struktur kurikulum, mata pelajaran, data guru, pembagian tugas mengajar, CP, ATP, dan perangkat pembelajaran."
        actions={
          <>
            <button type="button" onClick={handleExport} disabled={items.length === 0} className={btnSecondaryCls}>
              <Download className="w-4 h-4" />
              Ekspor Excel
            </button>
            {canEdit && (
              <button type="button" onClick={openCreate} className={btnPrimaryCls}>
                <Plus className="w-4 h-4" />
                Tambah Data
              </button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Filter jenis dokumen kurikulum"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="text-xs font-medium px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1E36] text-slate-700 dark:text-slate-200"
        >
          <option value="semua">Semua Jenis ({items.length})</option>
          {Object.entries(CURRICULUM_TYPE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingRows count={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="w-5 h-5" />}
          title="Belum ada data kurikulum"
          description="Tambahkan dokumen KSP, mata pelajaran, data guru, pembagian tugas mengajar, atau perangkat pembelajaran."
          action={
            canEdit && (
              <button type="button" onClick={openCreate} className={btnPrimaryCls}>
                <Plus className="w-4 h-4" />
                Tambah Data Kurikulum
              </button>
            )
          }
        />
      ) : (
        <div className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-[#0B172A] text-left text-xs text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3 font-semibold">Judul / Nama</th>
                <th className="px-4 py-3 font-semibold">Jenis</th>
                <th className="px-4 py-3 font-semibold">Mapel / Guru</th>
                <th className="px-4 py-3 font-semibold text-right">JP/Minggu</th>
                <th className="px-4 py-3 font-semibold">Cakupan</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                {canEdit && <th className="px-4 py-3 font-semibold text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((it) => (
                <tr key={it.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-[#0B1F3A] dark:text-white">{it.title}</div>
                    {it.code && <div className="text-[11px] font-mono text-slate-500">{it.code} {it.gradeLevel ? `· Kelas ${it.gradeLevel}` : ''}</div>}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                    {CURRICULUM_TYPE_LABELS[it.itemType] || it.itemType}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                    {it.subjectName || '-'}{it.teacherName ? ` · ${it.teacherName}` : ''}
                  </td>
                  <td className="px-4 py-3 text-xs text-right font-mono tabular-nums">{it.hoursPerWeek || '-'}</td>
                  <td className="px-4 py-3 text-xs capitalize text-slate-600 dark:text-slate-300">{it.scope}</td>
                  <td className="px-4 py-3">
                    <StatusText label={it.status === 'aktif' ? 'Aktif' : it.status === 'draf' ? 'Draf' : 'Arsip'} tone={it.status === 'aktif' ? 'green' : 'neutral'} />
                  </td>
                  {canEdit && (
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button type="button" onClick={() => openEdit(it)} className="p-1.5 text-slate-500 hover:text-[#0B1F3A] dark:hover:text-white cursor-pointer" aria-label="Ubah">
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button type="button" onClick={() => setDeleting(it)} className="p-1.5 text-slate-500 hover:text-red-600 cursor-pointer" aria-label="Hapus">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Perbarui Data Kurikulum' : 'Tambah Data Kurikulum'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Jenis Dokumen / Master *</label>
              <select value={form.itemType} onChange={(e) => setForm({ ...form, itemType: e.target.value as CurriculumItemType })} className={inputCls}>
                {Object.entries(CURRICULUM_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Cakupan Periode</label>
              <select value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value as CurriculumItem['scope'] })} className={inputCls}>
                <option value="berkelanjutan">Berkelanjutan (lintas tahun)</option>
                <option value="tahunan">Tahunan (1 Tahun Pelajaran)</option>
                <option value="semesteran">Semesteran (1 Semester)</option>
              </select>
            </div>
          </div>
          <div>
            <label className={labelCls}>Judul / Nama *</label>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputCls} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelCls}>Kode</label>
              <input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Jenjang / Kelas</label>
              <input value={form.gradeLevel} onChange={(e) => setForm({ ...form, gradeLevel: e.target.value })} className={inputCls} placeholder="VII / VIII / IX" />
            </div>
            <div>
              <label className={labelCls}>Jam Pelajaran/Minggu</label>
              <input type="number" min={0} value={form.hoursPerWeek} onChange={(e) => setForm({ ...form, hoursPerWeek: Number(e.target.value) })} className={inputCls} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Mata Pelajaran</label>
              <input value={form.subjectName} onChange={(e) => setForm({ ...form, subjectName: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Nama Guru</label>
              <input value={form.teacherName} onChange={(e) => setForm({ ...form, teacherName: e.target.value })} className={inputCls} />
            </div>
          </div>
          <div>
            <label className={labelCls}>Uraian / Keterangan</label>
            <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputCls} />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryCls}>Batal</button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>{saving ? 'Menyimpan...' : 'Simpan Data'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Hapus Data Kurikulum"
        message={`Hapus "${deleting?.title}" dari pengelolaan kurikulum?`}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
