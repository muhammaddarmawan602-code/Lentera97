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
import { BookMarked, Edit2, Lock, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import { db, generateDocId, parseFriendlyError } from '../../lib/firebase';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { JournalEntryType, WorkJournal } from '../../types/academic';
import { formatTanggalID, getTodayISO, JOURNAL_TYPE_LABELS } from '../../lib/format';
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
} from '../../components/ui/Primitives';

export function JournalView() {
  const { firebaseUser, activeYearId, activeSemesterId, isOwner, canEdit, showToast, logActivity, openAiDrawer } =
    useWorkspace();
  const [entries, setEntries] = useState<WorkJournal[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<WorkJournal | null>(null);
  const [deleting, setDeleting] = useState<WorkJournal | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    entryType: 'jurnal' as JournalEntryType,
    title: '',
    content: '',
    date: getTodayISO(),
    isPrivate: false,
    reminderDate: '',
  });

  const loadData = useCallback(async () => {
    if (!firebaseUser || !activeYearId) return;
    setLoading(true);
    try {
      const publicQ = query(
        collection(db, 'journals'),
        where('academicYearId', '==', activeYearId),
        where('isPrivate', '==', false),
        limit(100)
      );
      const privQ = isOwner
        ? query(collection(db, 'journals'), where('academicYearId', '==', activeYearId), where('isPrivate', '==', true), limit(60))
        : query(collection(db, 'journals'), where('academicYearId', '==', activeYearId), where('isPrivate', '==', true), where('ownerId', '==', firebaseUser.uid), limit(60));

      const [pubSnap, privSnap] = await Promise.all([getDocs(publicQ), getDocs(privQ)]);
      const combined = [
        ...pubSnap.docs.map((d) => ({ id: d.id, ...d.data() } as WorkJournal)),
        ...privSnap.docs.map((d) => ({ id: d.id, ...d.data() } as WorkJournal)),
      ];
      const unique = Array.from(new Map(combined.map((r) => [r.id, r])).values());
      unique.sort((a, b) => b.date.localeCompare(a.date));
      setEntries(unique);
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, activeYearId, isOwner, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm({ entryType: 'jurnal', title: '', content: '', date: getTodayISO(), isPrivate: false, reminderDate: '' });
    setModalOpen(true);
  };

  const openEdit = (j: WorkJournal) => {
    setEditing(j);
    setForm({
      entryType: j.entryType,
      title: j.title,
      content: j.content,
      date: j.date,
      isPrivate: j.isPrivate,
      reminderDate: j.reminderDate || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !form.title.trim()) return;
    setSaving(true);
    try {
      const payload = {
        entryType: form.entryType,
        title: form.title.trim().slice(0, 200),
        content: form.content.trim().slice(0, 10000),
        date: form.date,
        isPrivate: form.isPrivate,
        reminderDate: form.reminderDate,
      };
      if (editing) {
        await updateDoc(doc(db, 'journals', editing.id), { ...payload, updatedAt: serverTimestamp() });
        showToast('Catatan buku kerja diperbarui.', 'sukses');
      } else {
        const id = generateDocId('jrn');
        await setDoc(doc(db, 'journals', id), {
          ...payload,
          academicYearId: activeYearId,
          semesterId: activeSemesterId,
          ownerId: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await logActivity('Menambah catatan', 'Buku Kerja Wakasek', payload.title);
        showToast('Catatan tersimpan.', 'sukses');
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
      await deleteDoc(doc(db, 'journals', deleting.id));
      showToast('Catatan dihapus.', 'sukses');
      setDeleting(null);
      await loadData();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    }
  };

  const filtered = entries.filter((e) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return `${e.title} ${e.content} ${JOURNAL_TYPE_LABELS[e.entryType]}`.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Buku Kerja Wakasek"
        subtitle="Jurnal harian, notulen rapat, keputusan, arahan, permasalahan, serta catatan pribadi dengan dukungan akses privat."
        actions={
          canEdit && (
            <button type="button" onClick={openCreate} className={btnPrimaryCls}>
              <Plus className="w-4 h-4" />
              Tulis Catatan
            </button>
          )
        }
      />

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
        <input
          type="search"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Cari judul atau isi catatan..."
          className={`${inputCls} pl-9`}
        />
      </div>

      {loading ? (
        <LoadingRows count={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<BookMarked className="w-5 h-5" />}
          title="Buku kerja masih kosong"
          description="Mulai catat agenda rapat, arahan penting, keputusan strategis, atau jurnal harian Anda."
          action={
            canEdit && (
              <button type="button" onClick={openCreate} className={btnPrimaryCls}>
                <Plus className="w-4 h-4" />
                Buat Catatan Pertama
              </button>
            )
          }
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => (
            <article key={item.id} className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-[#8F6814] dark:text-[#DFB54D]">
                      {JOURNAL_TYPE_LABELS[item.entryType]}
                    </span>
                    <span>·</span>
                    <span className="tabular-nums">{formatTanggalID(item.date)}</span>
                    {item.isPrivate && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-400 font-medium">
                          <Lock className="w-3 h-3" /> Privat
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="mt-1 text-base font-bold text-[#0B1F3A] dark:text-white">{item.title}</h3>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openAiDrawer('Buku Kerja Wakasek', `${item.title}\n${item.content}`)}
                    className="p-1.5 text-[#8F6814] dark:text-[#DFB54D] cursor-pointer"
                    aria-label="Rangkum dengan AI"
                  >
                    <Sparkles className="w-4 h-4" />
                  </button>
                  {(item.ownerId === firebaseUser?.uid || isOwner) && (
                    <>
                      <button type="button" onClick={() => openEdit(item)} className="p-1.5 text-slate-500 hover:text-[#0B1F3A] dark:hover:text-white cursor-pointer" aria-label="Ubah">
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button type="button" onClick={() => setDeleting(item)} className="p-1.5 text-slate-500 hover:text-red-600 cursor-pointer" aria-label="Hapus">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
              <p className="mt-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                {item.content}
              </p>
            </article>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Perbarui Catatan' : 'Tulis Catatan Buku Kerja'} size="lg">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelCls}>Jenis Catatan</label>
              <select value={form.entryType} onChange={(e) => setForm({ ...form, entryType: e.target.value as JournalEntryType })} className={inputCls}>
                {Object.entries(JOURNAL_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Tanggal</label>
              <input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Pengingat (Opsional)</label>
              <input type="date" value={form.reminderDate} onChange={(e) => setForm({ ...form, reminderDate: e.target.value })} className={inputCls} />
            </div>
          </div>
          <div>
            <label className={labelCls}>Judul *</label>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Isi Catatan *</label>
            <textarea rows={7} required value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} className={inputCls} />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={form.isPrivate}
              onChange={(e) => setForm({ ...form, isPrivate: e.target.checked })}
              className="rounded accent-[#0B1F3A]"
            />
            Jadikan catatan ini privat (hanya dapat dilihat oleh saya dan Pemilik Aplikasi)
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryCls}>Batal</button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>{saving ? 'Menyimpan...' : 'Simpan Catatan'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Hapus Catatan"
        message={`Hapus catatan "${deleting?.title}"?`}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
