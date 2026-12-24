import React, { useCallback, useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Archive,
  CheckCircle2,
  Edit2,
  Eye,
  Globe,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import { db, generateDocId, parseFriendlyError } from '../../lib/firebase';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { PublicationCategory, PublicationDraft } from '../../types/academic';
import {
  formatTanggalID,
  HERO_CAMPUS_URL,
  LITERASI_LAB_URL,
  PUB_CATEGORY_LABELS,
  SAINS_DIGITAL_URL,
} from '../../lib/format';
import {
  btnGoldCls,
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

const PRESET_COVERS = [
  { label: 'Tanpa gambar sampul', url: '' },
  { label: 'Kampus SMP Negeri 97 Jakarta', url: HERO_CAMPUS_URL },
  { label: 'Ruang Literasi & Diskusi', url: LITERASI_LAB_URL },
  { label: 'Laboratorium Sains & Digital', url: SAINS_DIGITAL_URL },
];

const STATUS_LABELS: Record<PublicationDraft['status'], string> = {
  draf: 'Draf',
  pemeriksaan: 'Menunggu Pemeriksaan',
  disetujui: 'Disetujui',
  diterbitkan: 'Diterbitkan ke Publik',
  diarsipkan: 'Diarsipkan',
};

const STATUS_TONES: Record<
  PublicationDraft['status'],
  'neutral' | 'navy' | 'gold' | 'green' | 'amber' | 'red'
> = {
  draf: 'neutral',
  pemeriksaan: 'amber',
  disetujui: 'navy',
  diterbitkan: 'green',
  diarsipkan: 'neutral',
};

export function PublicationsView() {
  const {
    profile,
    firebaseUser,
    activeYearId,
    activeSemesterId,
    activeYear,
    canEdit,
    canApprove,
    showToast,
    logActivity,
  } = useWorkspace();

  const [items, setItems] = useState<PublicationDraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>('semua');
  const [editorOpen, setEditorOpen] = useState(false);
  const [previewItem, setPreviewItem] = useState<PublicationDraft | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PublicationDraft | null>(null);
  const [editing, setEditing] = useState<PublicationDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [reviewNotes, setReviewNotes] = useState('');

  const [form, setForm] = useState({
    title: '',
    category: 'berita' as PublicationCategory,
    excerpt: '',
    content: '',
    coverImageUrl: '',
    status: 'draf' as 'draf' | 'pemeriksaan',
  });

  const loadData = useCallback(async () => {
    if (!activeYearId) return;
    setLoading(true);
    try {
      const q = query(
        collection(db, 'publications_draft'),
        where('academicYearId', '==', activeYearId),
        limit(100)
      );
      const snap = await getDocs(q);
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() } as PublicationDraft));
      rows.sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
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

  const openNew = () => {
    setEditing(null);
    setForm({
      title: '',
      category: 'berita',
      excerpt: '',
      content: '',
      coverImageUrl: HERO_CAMPUS_URL,
      status: 'draf',
    });
    setEditorOpen(true);
  };

  const openEdit = (item: PublicationDraft) => {
    setEditing(item);
    setForm({
      title: item.title,
      category: item.category,
      excerpt: item.excerpt,
      content: item.content,
      coverImageUrl: item.coverImageUrl || '',
      status: item.status === 'pemeriksaan' ? 'pemeriksaan' : 'draf',
    });
    setEditorOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile || !activeYearId || !activeSemesterId) return;
    if (!form.title.trim() || !form.content.trim()) {
      showToast('Judul dan isi publikasi wajib diisi.', 'error');
      return;
    }

    setSaving(true);
    try {
      const cover = form.coverImageUrl.trim();
      if (editing) {
        if (canApprove) {
          await updateDoc(doc(db, 'publications_draft', editing.id), {
            title: form.title.trim().slice(0, 200),
            category: form.category,
            excerpt: (form.excerpt.trim() || form.content.trim().slice(0, 220)).slice(0, 500),
            content: form.content.trim().slice(0, 15000),
            coverImageUrl: cover.slice(0, 600),
            status: form.status,
            reviewNotes: editing.reviewNotes || '',
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(doc(db, 'publications_draft', editing.id), {
            title: form.title.trim().slice(0, 200),
            category: form.category,
            excerpt: (form.excerpt.trim() || form.content.trim().slice(0, 220)).slice(0, 500),
            content: form.content.trim().slice(0, 15000),
            coverImageUrl: cover.slice(0, 600),
            status: form.status,
            updatedAt: serverTimestamp(),
          });
        }
        await logActivity('memperbarui draf publikasi', 'Publikasi Akademik', form.title.trim());
        showToast('Draf publikasi diperbarui.', 'sukses');
      } else {
        const id = generateDocId('pub');
        await setDoc(doc(db, 'publications_draft', id), {
          title: form.title.trim().slice(0, 200),
          category: form.category,
          excerpt: (form.excerpt.trim() || form.content.trim().slice(0, 220)).slice(0, 500),
          content: form.content.trim().slice(0, 15000),
          coverImageUrl: cover.slice(0, 600),
          status: form.status,
          reviewNotes: '',
          authorName: profile.displayName || profile.email,
          academicYearId: activeYearId,
          semesterId: activeSemesterId,
          ownerId: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await logActivity('membuat draf publikasi', 'Publikasi Akademik', form.title.trim());
        showToast(
          form.status === 'pemeriksaan'
            ? 'Publikasi diajukan untuk pemeriksaan pimpinan.'
            : 'Draf publikasi tersimpan.',
          'sukses'
        );
      }
      setEditorOpen(false);
      await loadData();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePublishAction = async (
    item: PublicationDraft,
    nextStatus: PublicationDraft['status'],
    notes?: string
  ) => {
    if (!firebaseUser || !canApprove) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, 'publications_draft', item.id), {
        title: item.title,
        category: item.category,
        excerpt: item.excerpt,
        content: item.content,
        coverImageUrl: item.coverImageUrl || '',
        status: nextStatus,
        reviewNotes: (notes ?? item.reviewNotes ?? '').slice(0, 1500),
        updatedAt: serverTimestamp(),
      });

      const pubRef = doc(db, 'public_publications', item.id);
      if (nextStatus === 'diterbitkan') {
        const existingPub = await getDoc(pubRef);
        if (existingPub.exists()) {
          await updateDoc(pubRef, {
            title: item.title.slice(0, 200),
            category: item.category,
            excerpt: item.excerpt.slice(0, 500),
            content: item.content.slice(0, 15000),
            coverImageUrl: (item.coverImageUrl || '').slice(0, 600),
            academicYearLabel: activeYear?.label || '2026/2027',
            authorUnit: 'Bidang Akademik SMP Negeri 97 Jakarta',
          });
        } else {
          await setDoc(pubRef, {
            title: item.title.slice(0, 200),
            category: item.category,
            excerpt: item.excerpt.slice(0, 500),
            content: item.content.slice(0, 15000),
            coverImageUrl: (item.coverImageUrl || '').slice(0, 600),
            status: 'diterbitkan',
            publishedAt: serverTimestamp(),
            academicYearLabel: activeYear?.label || '2026/2027',
            authorUnit: 'Bidang Akademik SMP Negeri 97 Jakarta',
            ownerId: firebaseUser.uid,
          });
        }
        await logActivity('menerbitkan ke portal publik', 'Publikasi Akademik', item.title);
        showToast('Artikel berhasil diterbitkan ke halaman publik.', 'sukses');
      } else if (nextStatus === 'diarsipkan' || nextStatus === 'draf') {
        await deleteDoc(pubRef).catch(() => undefined);
        await logActivity(
          nextStatus === 'diarsipkan' ? 'mengarsipkan publikasi' : 'mengembalikan ke draf',
          'Publikasi Akademik',
          item.title
        );
        showToast(
          nextStatus === 'diarsipkan'
            ? 'Publikasi diarsipkan dan diturunkan dari area publik.'
            : 'Publikasi dikembalikan menjadi draf.',
          'info'
        );
      } else {
        await logActivity('memperbarui status publikasi', 'Publikasi Akademik', item.title);
        showToast(`Status diubah menjadi ${STATUS_LABELS[nextStatus]}.`, 'sukses');
      }

      setPreviewItem(null);
      setReviewNotes('');
      await loadData();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteDoc(doc(db, 'publications_draft', deleteTarget.id));
      if (canApprove) {
        await deleteDoc(doc(db, 'public_publications', deleteTarget.id)).catch(() => undefined);
      }
      await logActivity('menghapus publikasi', 'Publikasi Akademik', deleteTarget.title);
      showToast('Publikasi dihapus.', 'info');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const filtered = items.filter((it) => filterStatus === 'semua' || it.status === filterStatus);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Publikasi Akademik"
        subtitle="Kelola draf informasi, berita, dan program unggulan sebelum diterbitkan ke portal publik SMP Negeri 97 Jakarta."
        actions={
          canEdit && (
            <button type="button" onClick={openNew} className={btnPrimaryCls}>
              <Plus className="w-4 h-4" />
              Buat Draf Publikasi
            </button>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {[
          { key: 'semua', label: 'Semua' },
          { key: 'draf', label: 'Draf' },
          { key: 'pemeriksaan', label: 'Menunggu Pemeriksaan' },
          { key: 'disetujui', label: 'Disetujui' },
          { key: 'diterbitkan', label: 'Diterbitkan' },
          { key: 'diarsipkan', label: 'Diarsipkan' },
        ].map((tab) => {
          const count =
            tab.key === 'semua' ? items.length : items.filter((i) => i.status === tab.key).length;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilterStatus(tab.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                filterStatus === tab.key
                  ? 'bg-[#0B1F3A] text-white dark:bg-[#C99A2E] dark:text-[#061224]'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label} ({count})
            </button>
          );
        })}
      </div>

      {loading ? (
        <LoadingRows count={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Globe className="w-5 h-5" />}
          title="Belum ada draf publikasi"
          description="Konten yang diterbitkan di sini akan tampil di halaman publik sekolah. Data internal dan nilai murid tidak pernah dipublikasikan secara otomatis."
          action={
            canEdit ? (
              <button type="button" onClick={openNew} className={btnPrimaryCls}>
                <Plus className="w-4 h-4" />
                Tulis Publikasi Pertama
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((item) => {
            const isOwnerDoc = item.ownerId === firebaseUser?.uid;
            const canModify = canApprove || (canEdit && isOwnerDoc && item.status !== 'diterbitkan');
            const canDel = canApprove || (canEdit && isOwnerDoc && item.status === 'draf');
            return (
              <article
                key={item.id}
                className="flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] overflow-hidden"
              >
                {item.coverImageUrl && (
                  <div className="aspect-[16/9] w-full bg-slate-100 dark:bg-slate-900 overflow-hidden">
                    <img
                      src={item.coverImageUrl}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="truncate">{PUB_CATEGORY_LABELS[item.category] || item.category}</span>
                    <StatusText label={STATUS_LABELS[item.status]} tone={STATUS_TONES[item.status]} />
                  </div>
                  <h3 className="mt-2 text-base font-bold text-[#0B1F3A] dark:text-white line-clamp-2">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 line-clamp-2 flex-1">
                    {item.excerpt}
                  </p>
                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400 truncate">
                      {item.authorName || 'Tim Akademik'} · {formatTanggalID(item.updatedAt)}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewItem(item);
                          setReviewNotes(item.reviewNotes || '');
                        }}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-[#0B1F3A] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        title="Pratinjau & Tindak Lanjut"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      {canModify && (
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#0B1F3A] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          title="Sunting draf"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                      )}
                      {canDel && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                          title="Hapus"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Editor Modal */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editing ? 'Sunting Draf Publikasi' : 'Buat Draf Publikasi Baru'}
        subtitle="Publikasi baru akan melalui pemeriksaan pimpinan sebelum tampil di portal publik."
        size="xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className={labelCls}>Judul Publikasi</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Contoh: Peluncuran Program Literasi Digital Semester 1"
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>Kategori</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as PublicationCategory })}
                className={inputCls}
              >
                {Object.entries(PUB_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelCls}>Status Penyimpanan</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as 'draf' | 'pemeriksaan' })}
                className={inputCls}
              >
                <option value="draf">Simpan sebagai Draf</option>
                <option value="pemeriksaan">Ajukan untuk Pemeriksaan</option>
              </select>
            </div>
          </div>

          <div>
            <label className={labelCls}>Gambar Sampul (Pilih preset atau tautan HTTPS)</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={PRESET_COVERS.some((p) => p.url === form.coverImageUrl) ? form.coverImageUrl : '__custom__'}
                onChange={(e) => {
                  if (e.target.value !== '__custom__') {
                    setForm({ ...form, coverImageUrl: e.target.value });
                  }
                }}
                className={inputCls}
              >
                {PRESET_COVERS.map((p) => (
                  <option key={p.label} value={p.url}>
                    {p.label}
                  </option>
                ))}
                <option value="__custom__">Tautan gambar eksternal</option>
              </select>
              <input
                type="text"
                value={form.coverImageUrl}
                onChange={(e) => setForm({ ...form, coverImageUrl: e.target.value })}
                placeholder="https://... atau biarkan preset"
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className={labelCls}>Ringkasan Singkat (tampil di kartu portal publik)</label>
            <textarea
              rows={2}
              value={form.excerpt}
              onChange={(e) => setForm({ ...form, excerpt: e.target.value })}
              placeholder="Ringkasan 1–2 kalimat yang informatif..."
              className={inputCls}
            />
          </div>

          <div>
            <label className={labelCls}>Isi Lengkap Publikasi</label>
            <textarea
              rows={8}
              required
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              placeholder="Tuliskan isi artikel atau informasi akademik dalam Bahasa Indonesia yang jelas dan santun..."
              className={inputCls}
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setEditorOpen(false)} className={btnSecondaryCls}>
              Batal
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Menyimpan...' : form.status === 'pemeriksaan' ? 'Ajukan Pemeriksaan' : 'Simpan Draf'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Preview & Approval Modal */}
      <Modal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        title={previewItem?.title || ''}
        subtitle={
          previewItem
            ? `${PUB_CATEGORY_LABELS[previewItem.category]} · ${STATUS_LABELS[previewItem.status]} · ${previewItem.authorName || 'Tim Akademik'}`
            : ''
        }
        size="xl"
      >
        {previewItem && (
          <div className="space-y-5">
            {previewItem.coverImageUrl && (
              <img
                src={previewItem.coverImageUrl}
                alt={previewItem.title}
                referrerPolicy="no-referrer"
                className="w-full max-h-72 object-cover rounded-lg"
              />
            )}
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-[#0B172A] p-3.5 rounded-lg">
              {previewItem.excerpt}
            </p>
            <div className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
              {previewItem.content}
            </div>

            {previewItem.reviewNotes && !canApprove && (
              <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
                <strong className="block mb-1">Catatan Pemeriksaan:</strong>
                {previewItem.reviewNotes}
              </div>
            )}

            {canApprove && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div>
                  <label className={labelCls}>Catatan Pemeriksaan Pimpinan (internal)</label>
                  <textarea
                    rows={2}
                    value={reviewNotes}
                    onChange={(e) => setReviewNotes(e.target.value)}
                    placeholder="Tambahkan arahan revisi atau catatan persetujuan..."
                    className={inputCls}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {previewItem.status !== 'diterbitkan' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handlePublishAction(previewItem, 'diterbitkan', reviewNotes)}
                      className={btnGoldCls}
                    >
                      <Globe className="w-4 h-4" />
                      Setujui & Terbitkan ke Publik
                    </button>
                  )}
                  {previewItem.status === 'pemeriksaan' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handlePublishAction(previewItem, 'disetujui', reviewNotes)}
                      className={btnPrimaryCls}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Setujui Dulu
                    </button>
                  )}
                  {previewItem.status !== 'draf' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handlePublishAction(previewItem, 'draf', reviewNotes)}
                      className={btnSecondaryCls}
                    >
                      <Send className="w-4 h-4" />
                      Kembalikan ke Draf
                    </button>
                  )}
                  {previewItem.status !== 'diarsipkan' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handlePublishAction(previewItem, 'diarsipkan', reviewNotes)}
                      className={btnSecondaryCls}
                    >
                      <Archive className="w-4 h-4" />
                      Arsipkan & Turunkan
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus publikasi?"
        message={`Publikasi "${deleteTarget?.title}" akan dihapus dari daftar.`}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={saving}
      />
    </div>
  );
}
