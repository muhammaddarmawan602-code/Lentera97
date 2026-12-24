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
import {
  Archive,
  ExternalLink,
  Eye,
  FolderOpen,
  Link2,
  Loader2,
  Plus,
  Search,
  Star,
  Trash2,
  Youtube,
} from 'lucide-react';
import { db, generateDocId, parseFriendlyError } from '../../lib/firebase';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { FileAsset } from '../../types/academic';
import { ARCHIVE_CATEGORIES, formatFileSize, formatTanggalID } from '../../lib/format';
import { inspectExternalUrl } from '../../lib/aiClient';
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

const SOURCE_LABELS: Record<string, string> = {
  lokal: 'File Lokal (Metadata)',
  gdrive: 'Google Drive',
  youtube: 'YouTube',
  url: 'URL Website',
};

const MECH_LABELS: Record<string, string> = {
  tautan_eksternal: 'Tautan Eksternal',
  internal: 'Penyimpanan Internal',
  sinkronisasi: 'Sinkronisasi Resmi',
};

export function FilesArchiveView({ mode = 'file' }: { mode?: 'file' | 'arsip' }) {
  const { firebaseUser, profile, activeYearId, activeSemesterId, isOwner, canEdit, showToast, logActivity } =
    useWorkspace();

  const [files, setFiles] = useState<FileAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [catFilter, setCatFilter] = useState('semua');
  const [favOnly, setFavOnly] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [previewItem, setPreviewItem] = useState<FileAsset | null>(null);
  const [deleting, setDeleting] = useState<FileAsset | null>(null);
  const [saving, setSaving] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const [inspectNote, setInspectNote] = useState('');

  const [form, setForm] = useState({
    name: '',
    description: '',
    category: mode === 'arsip' ? 'Surat' : 'Dokumen Kurikulum',
    folder: mode === 'arsip' ? 'Arsip Resmi' : 'Umum',
    format: 'PDF',
    sizeBytes: 0,
    sourceType: 'url' as FileAsset['sourceType'],
    storageMechanism: 'tautan_eksternal' as FileAsset['storageMechanism'],
    url: '',
    externalId: '',
    summary: '',
    tagsRaw: '',
    accessLevel: 'internal' as FileAsset['accessLevel'],
  });

  const loadData = useCallback(async () => {
    if (!firebaseUser || !activeYearId) return;
    setLoading(true);
    try {
      const publicSnap = await getDocs(
        query(collection(db, 'files'), where('accessLevel', 'in', ['internal', 'terbatas', 'publik']), limit(120))
      );
      let rows = publicSnap.docs.map((d) => ({ id: d.id, ...d.data() } as FileAsset));
      if (isOwner) {
        try {
          const privSnap = await getDocs(
            query(collection(db, 'files'), where('accessLevel', '==', 'privat'), limit(40))
          );
          rows = [...rows, ...privSnap.docs.map((d) => ({ id: d.id, ...d.data() } as FileAsset))];
        } catch {
          // ignore
        }
      } else {
        try {
          const privSnap = await getDocs(
            query(collection(db, 'files'), where('accessLevel', '==', 'privat'), where('ownerId', '==', firebaseUser.uid), limit(40))
          );
          rows = [...rows, ...privSnap.docs.map((d) => ({ id: d.id, ...d.data() } as FileAsset))];
        } catch {
          // ignore
        }
      }
      const unique = Array.from(new Map(rows.map((r) => [r.id, r])).values());
      unique.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      setFiles(unique);
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, activeYearId, isOwner, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleInspectUrl = async () => {
    if (!form.url.trim()) return;
    setInspecting(true);
    setInspectNote('');
    try {
      const info = await inspectExternalUrl(form.url.trim());
      setForm((prev) => ({
        ...prev,
        sourceType: info.sourceType,
        storageMechanism: info.storageMechanism,
        externalId: info.externalId || '',
        format: info.format,
      }));
      setInspectNote(info.note);
      showToast('Tautan berhasil divalidasi.', 'sukses');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'URL tidak valid.', 'error');
    } finally {
      setInspecting(false);
    }
  };

  const handleLocalFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const ext = f.name.split('.').pop()?.toUpperCase() || 'FILE';
    setForm((prev) => ({
      ...prev,
      name: prev.name || f.name.replace(/\.[^.]+$/, ''),
      format: ext.slice(0, 20),
      sizeBytes: f.size,
      sourceType: 'lokal',
      storageMechanism: 'internal',
    }));
    setInspectNote(
      'Metadata berkas lokal terbaca. Untuk penyimpanan biner lintas perangkat, unggah berkas ke Google Drive lalu tautkan URL-nya atau konfigurasi penyimpanan awan.'
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !form.name.trim()) return;
    setSaving(true);
    try {
      const tags = form.tagsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 12);

      const id = generateDocId('fil');
      await setDoc(doc(db, 'files', id), {
        name: form.name.trim().slice(0, 200),
        description: form.description.trim().slice(0, 1500),
        category: form.category,
        folder: form.folder.trim().slice(0, 100) || 'Umum',
        format: form.format.slice(0, 40),
        sizeBytes: Number(form.sizeBytes) || 0,
        sourceType: form.sourceType,
        storageMechanism: form.storageMechanism,
        url: form.url.trim().slice(0, 1000),
        externalId: form.externalId.slice(0, 128),
        summary: form.summary.trim().slice(0, 2000),
        tags,
        accessLevel: form.accessLevel,
        isFavorite: false,
        version: 1,
        uploadedByName: profile?.displayName || profile?.email || '',
        academicYearId: activeYearId,
        semesterId: activeSemesterId,
        ownerId: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logActivity('Menambah file/arsip', mode === 'arsip' ? 'Arsip Digital' : 'Pusat File', form.name);
      showToast('Dokumen berhasil dicatat.', 'sukses');
      setAddOpen(false);
      setInspectNote('');
      setForm({
        name: '',
        description: '',
        category: mode === 'arsip' ? 'Surat' : 'Dokumen Kurikulum',
        folder: mode === 'arsip' ? 'Arsip Resmi' : 'Umum',
        format: 'PDF',
        sizeBytes: 0,
        sourceType: 'url',
        storageMechanism: 'tautan_eksternal',
        url: '',
        externalId: '',
        summary: '',
        tagsRaw: '',
        accessLevel: 'internal',
      });
      await loadData();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleFav = async (f: FileAsset) => {
    try {
      await updateDoc(doc(db, 'files', f.id), {
        isFavorite: !f.isFavorite,
        updatedAt: serverTimestamp(),
      });
      setFiles((prev) => prev.map((x) => (x.id === f.id ? { ...x, isFavorite: !x.isFavorite } : x)));
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await deleteDoc(doc(db, 'files', deleting.id));
      showToast('Item dihapus.', 'sukses');
      setDeleting(null);
      await loadData();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    }
  };

  const filtered = files.filter((f) => {
    if (favOnly && !f.isFavorite) return false;
    if (catFilter !== 'semua' && f.category !== catFilter) return false;
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      const hay = `${f.name} ${f.description || ''} ${f.summary || ''} ${f.category} ${(f.tags || []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={mode === 'arsip' ? 'Arsip Digital Cerdas' : 'Pusat File dan Media'}
        subtitle={
          mode === 'arsip'
            ? 'Penyimpanan terstruktur SK, Surat, Notulen, Berita Acara, Laporan, dan bukti dukung dengan pencarian nama, ringkasan, dan tag.'
            : 'Kelola dokumen, tautan Google Drive, video YouTube, dan referensi web dalam satu pusat lintas modul.'
        }
        actions={
          canEdit && (
            <button type="button" onClick={() => setAddOpen(true)} className={btnPrimaryCls}>
              <Plus className="w-4 h-4" />
              Tambah File / Tautan
            </button>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari nama, ringkasan, atau tag..."
            className={`${inputCls} pl-9`}
          />
        </div>

        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="text-xs font-medium px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1E36] text-slate-700 dark:text-slate-200"
        >
          <option value="semua">Semua Kategori</option>
          {ARCHIVE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>

        <button
          type="button"
          onClick={() => setFavOnly((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
            favOnly
              ? 'border-[#C99A2E] bg-[#FDF9EE] dark:bg-[#C99A2E]/20 text-[#8F6814] dark:text-[#DFB54D]'
              : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
          }`}
        >
          <Star className="w-3.5 h-3.5" fill={favOnly ? 'currentColor' : 'none'} />
          Favorit
        </button>
      </div>

      {loading ? (
        <LoadingRows count={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={mode === 'arsip' ? <Archive className="w-5 h-5" /> : <FolderOpen className="w-5 h-5" />}
          title="Belum ada dokumen atau media"
          description="Tambahkan tautan Google Drive, video YouTube, URL referensi, atau metadata file resmi untuk digunakan lintas modul."
          action={
            canEdit && (
              <button type="button" onClick={() => setAddOpen(true)} className={btnPrimaryCls}>
                <Plus className="w-4 h-4" />
                Tambah Sekarang
              </button>
            )
          }
        />
      ) : (
        <div className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-[#0B172A] text-left text-xs text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3 font-semibold">Nama & Sumber</th>
                <th className="px-4 py-3 font-semibold">Kategori / Folder</th>
                <th className="px-4 py-3 font-semibold">Mekanisme</th>
                <th className="px-4 py-3 font-semibold">Akses</th>
                <th className="px-4 py-3 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((f) => (
                <tr key={f.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      {f.sourceType === 'youtube' && <Youtube className="w-4 h-4 text-red-600 shrink-0" />}
                      {f.sourceType === 'gdrive' && <Link2 className="w-4 h-4 text-[#1D3C6A] dark:text-[#93B4E5] shrink-0" />}
                      <span className="font-semibold text-[#0B1F3A] dark:text-white">{f.name}</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {SOURCE_LABELS[f.sourceType]} · {f.format || '-'} · {formatFileSize(f.sizeBytes)} · v{f.version || 1}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                    <div>{f.category}</div>
                    <div className="text-slate-400">{f.folder || 'Umum'}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                    {MECH_LABELS[f.storageMechanism]}
                  </td>
                  <td className="px-4 py-3">
                    <StatusText
                      label={f.accessLevel === 'privat' ? 'Privat' : f.accessLevel === 'terbatas' ? 'Terbatas' : f.accessLevel === 'publik' ? 'Publik' : 'Internal'}
                      tone={f.accessLevel === 'privat' ? 'red' : f.accessLevel === 'terbatas' ? 'amber' : 'navy'}
                    />
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button type="button" onClick={() => toggleFav(f)} className={`p-1.5 cursor-pointer ${f.isFavorite ? 'text-[#C99A2E]' : 'text-slate-400 hover:text-[#C99A2E]'}`} aria-label="Favorit">
                      <Star className="w-4 h-4" fill={f.isFavorite ? 'currentColor' : 'none'} />
                    </button>
                    <button type="button" onClick={() => setPreviewItem(f)} className="p-1.5 text-slate-500 hover:text-[#0B1F3A] dark:hover:text-white cursor-pointer" aria-label="Pratinjau">
                      <Eye className="w-4 h-4" />
                    </button>
                    {canEdit && (
                      <button type="button" onClick={() => setDeleting(f)} className="p-1.5 text-slate-500 hover:text-red-600 cursor-pointer" aria-label="Hapus">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add File / Link Modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Tambah File atau Tautan Eksternal" size="lg">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-2 p-4 rounded-xl bg-slate-50 dark:bg-[#0B172A]">
            <label className={labelCls}>Masukkan URL (YouTube, Google Drive, atau Website)</label>
            <div className="flex gap-2">
              <input
                type="url"
                value={form.url}
                onChange={(e) => setForm({ ...form, url: e.target.value })}
                placeholder="https://drive.google.com/... atau https://youtube.com/watch?v=..."
                className={inputCls}
              />
              <button type="button" onClick={handleInspectUrl} disabled={inspecting || !form.url.trim()} className={btnSecondaryCls}>
                {inspecting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Periksa URL'}
              </button>
            </div>
            <div className="pt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
              <span>Atau pilih berkas lokal (catat metadata):</span>
              <input type="file" onChange={handleLocalFilePick} className="text-xs" />
            </div>
            {inspectNote && (
              <p className="text-xs text-[#8F6814] dark:text-[#DFB54D] pt-1 leading-relaxed">{inspectNote}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className={labelCls}>Nama Dokumen / Media *</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Kategori</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={inputCls}>
                {ARCHIVE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Folder</label>
              <input value={form.folder} onChange={(e) => setForm({ ...form, folder: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Tingkat Akses</label>
              <select value={form.accessLevel} onChange={(e) => setForm({ ...form, accessLevel: e.target.value as FileAsset['accessLevel'] })} className={inputCls}>
                <option value="internal">Internal Tim</option>
                <option value="terbatas">Terbatas</option>
                <option value="privat">Privat (Hanya Saya & Pemilik)</option>
                <option value="publik">Publik</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Tag (pisahkan dengan koma)</label>
              <input value={form.tagsRaw} onChange={(e) => setForm({ ...form, tagsRaw: e.target.value })} className={inputCls} placeholder="kurikulum, semester 1, resmi" />
            </div>
          </div>

          <div>
            <label className={labelCls}>Deskripsi / Ringkasan Isi</label>
            <textarea rows={3} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} className={inputCls} />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setAddOpen(false)} className={btnSecondaryCls}>Batal</button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>{saving ? 'Menyimpan...' : 'Simpan Dokumen'}</button>
          </div>
        </form>
      </Modal>

      {/* Preview Modal */}
      <Modal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        title={previewItem?.name || ''}
        subtitle={
          previewItem
            ? `${SOURCE_LABELS[previewItem.sourceType]} · ${MECH_LABELS[previewItem.storageMechanism]} · ${formatTanggalID(previewItem.createdAt)}`
            : ''
        }
        size="xl"
      >
        {previewItem && (
          <div className="space-y-4">
            {previewItem.sourceType === 'youtube' && previewItem.externalId ? (
              <div className="aspect-video w-full rounded-lg overflow-hidden bg-black">
                <iframe
                  title={previewItem.name}
                  src={`https://www.youtube-nocookie.com/embed/${previewItem.externalId}`}
                  className="w-full h-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            ) : previewItem.sourceType === 'gdrive' && previewItem.externalId ? (
              <div className="aspect-[16/10] w-full rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50">
                <iframe
                  title={previewItem.name}
                  src={`https://drive.google.com/file/d/${previewItem.externalId}/preview`}
                  className="w-full h-full"
                />
              </div>
            ) : (
              <div className="p-5 rounded-xl bg-slate-50 dark:bg-[#0B172A] text-sm text-slate-600 dark:text-slate-300">
                Pratinjau langsung tidak tersedia untuk jenis file/tautan ini. Silakan periksa ringkasan di bawah atau buka tautan sumber aslinya.
              </div>
            )}

            {previewItem.summary && (
              <div className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                {previewItem.summary}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              <span>Kategori: {previewItem.category} · Folder: {previewItem.folder || '-'} · Diunggah: {previewItem.uploadedByName || '-'}</span>
              {previewItem.url && (
                <a
                  href={previewItem.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-[#0B1F3A] dark:text-[#DFB54D] hover:underline"
                >
                  Buka Sumber Asli
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Hapus Dokumen"
        message={`Hapus "${deleting?.name}" dari daftar dokumen?`}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
