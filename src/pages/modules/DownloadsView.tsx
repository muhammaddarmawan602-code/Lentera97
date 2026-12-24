import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  Download,
  Edit2,
  ExternalLink,
  Eye,
  FilePlus2,
  FileUp,
  Globe,
  Link2,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Youtube,
} from 'lucide-react';
import { db, generateDocId, parseFriendlyError } from '../../lib/firebase';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import {
  DownloadCategory,
  DownloadItem,
  DownloadSourceType,
  PdfExportSettings,
} from '../../types/academic';
import {
  DOWNLOAD_CATEGORY_LABELS,
  DOWNLOAD_SOURCE_LABELS,
  formatFileSize,
  formatTanggalID,
} from '../../lib/format';
import { AiAction, AiMode, callLenteraAi, inspectExternalUrl } from '../../lib/aiClient';
import { loadSavedPdfSettings } from '../../lib/pdfGenerator';
import { PdfStudioModal } from '../../components/PdfStudioModal';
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

const DOC_TEMPLATES: Record<string, string> = {
  'Surat Edaran':
    'Nomor: \nLampiran: -\nPerihal: \n\nYth. Bapak/Ibu Orang Tua / Wali Murid\nSMP Negeri 97 Jakarta\n\nDengan hormat,\nSehubungan dengan agenda akademik Tahun Pelajaran berjalan, kami sampaikan beberapa hal penting sebagai berikut:\n\n1. \n2. \n\nDemikian surat edaran ini kami sampaikan untuk diperhatikan dan dilaksanakan dengan sebaik-baiknya.',
  'Kalender Program':
    '# Kalender Program Akademik\nUraikan periode pelaksanaan dan tujuan umum.\n\n# Rincian Agenda Semester 1\n- Juli: \n- Agustus: \n- September: \n- Oktober: \n- November: \n- Desember: \n\n# Catatan Penting\nTuliskan informasi penyesuaian jadwal bila ada.',
  Pengumuman:
    '# Pengumuman Resmi\nSampaikan ringkasan informasi utama bagi murid, orang tua/wali, dan warga sekolah.\n\n# Jadwal & Ketentuan\n- Tanggal: \n- Waktu: \n- Keterangan: \n\n# Kontak Informasi\nHubungi wali kelas atau bidang akademik pada jam kerja sekolah.',
  'Panduan Akademik':
    '# Pendahuluan\nTujuan dan sasaran panduan.\n\n# Tata Cara & Ketentuan\n1. \n2. \n\n# Tanya Jawab Singkat\nTambahkan hal yang paling sering ditanyakan.',
  'Format Kustom': '',
};

const MAX_DIRECT_UPLOAD_BYTES = 600 * 1024; // ~600 KB agar aman disimpan dalam 1 dokumen Firestore (< 1 MiB)

export function DownloadsView() {
  const {
    profile,
    firebaseUser,
    activeYearId,
    activeSemesterId,
    activeYear,
    activeSemester,
    canEdit,
    canApprove,
    showToast,
    logActivity,
  } = useWorkspace();

  const [items, setItems] = useState<DownloadItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('semua');
  const [filterStatus, setFilterStatus] = useState('semua');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DownloadItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DownloadItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiMode, setAiMode] = useState<AiMode>('cepat');
  const [aiPrompt, setAiPrompt] = useState('');
  const [pullingContext, setPullingContext] = useState(false);

  const [previewItem, setPreviewItem] = useState<DownloadItem | null>(null);
  const [pdfStudioTarget, setPdfStudioTarget] = useState<{
    title: string;
    subtitle: string;
    bodyText: string;
  } | null>(null);
  const [pdfSettings, setPdfSettings] = useState<PdfExportSettings>(() =>
    loadSavedPdfSettings(activeYear?.label || '2026/2027')
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [form, setForm] = useState<{
    title: string;
    description: string;
    category: DownloadCategory;
    sourceType: DownloadSourceType;
    url: string;
    externalId: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    fileDataUrl: string;
    content: string;
    docTemplateType: string;
    status: DownloadItem['status'];
  }>({
    title: '',
    description: '',
    category: 'kalender_program',
    sourceType: 'upload',
    url: '',
    externalId: '',
    fileName: '',
    mimeType: '',
    sizeBytes: 0,
    fileDataUrl: '',
    content: DOC_TEMPLATES['Kalender Program'],
    docTemplateType: 'Kalender Program',
    status: 'draf',
  });

  useEffect(() => {
    setPdfSettings((prev) => ({ ...prev, academicYearLabel: activeYear?.label || '2026/2027' }));
  }, [activeYear?.label]);

  const loadData = useCallback(async () => {
    if (!activeYearId) return;
    setLoading(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'download_items'), where('academicYearId', '==', activeYearId), limit(120))
      );
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() } as DownloadItem));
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

  const openCreate = (initialSource: DownloadSourceType = 'upload') => {
    setEditing(null);
    setAiPrompt('');
    setForm({
      title: '',
      description: '',
      category: initialSource === 'ai_doc' ? 'surat_edaran' : 'kalender_program',
      sourceType: initialSource,
      url: '',
      externalId: '',
      fileName: '',
      mimeType: '',
      sizeBytes: 0,
      fileDataUrl: '',
      content: initialSource === 'ai_doc' ? DOC_TEMPLATES['Surat Edaran'] : '',
      docTemplateType: initialSource === 'ai_doc' ? 'Surat Edaran' : 'Format Kustom',
      status: canApprove ? 'diterbitkan' : 'draf',
    });
    setModalOpen(true);
  };

  const openEdit = (item: DownloadItem) => {
    setEditing(item);
    setAiPrompt('');
    setForm({
      title: item.title,
      description: item.description || '',
      category: item.category,
      sourceType: item.sourceType,
      url: item.url || '',
      externalId: item.externalId || '',
      fileName: item.fileName || '',
      mimeType: item.mimeType || '',
      sizeBytes: item.sizeBytes || 0,
      fileDataUrl: item.fileDataUrl || '',
      content: item.content || '',
      docTemplateType: item.docTemplateType || 'Format Kustom',
      status: item.status,
    });
    setModalOpen(true);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_DIRECT_UPLOAD_BYTES) {
      showToast(
        'Ukuran file melebihi 600 KB untuk penyimpanan langsung. Unggah ke Google Drive lalu tempel tautannya pada tab Tautan Eksternal.',
        'error'
      );
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((prev) => ({
        ...prev,
        sourceType: 'upload',
        fileName: file.name.slice(0, 200),
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        fileDataUrl: String(reader.result || ''),
        title: prev.title || file.name.replace(/\.[^.]+$/, ''),
      }));
      showToast(`Berkas "${file.name}" siap disimpan untuk diunduh.`, 'sukses');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleInspectUrl = async () => {
    if (!form.url.trim()) {
      showToast('Masukkan tautan HTTPS terlebih dahulu.', 'error');
      return;
    }
    setInspecting(true);
    try {
      const info = await inspectExternalUrl(form.url.trim());
      setForm((prev) => ({
        ...prev,
        sourceType: info.sourceType,
        externalId: info.externalId || '',
        description: prev.description || info.note,
      }));
      showToast(
        info.sourceType === 'youtube'
          ? 'Video YouTube terdeteksi dan siap disematkan di Pusat Unduhan.'
          : info.sourceType === 'gdrive'
          ? 'Tautan Google Drive terverifikasi sebagai tautan eksternal.'
          : 'Tautan HTTPS valid dan siap ditambahkan.',
        'sukses'
      );
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setInspecting(false);
    }
  };

  const handlePullSchoolData = async (target: 'kalender' | 'program') => {
    if (!activeYearId) return;
    setPullingContext(true);
    try {
      if (target === 'kalender') {
        const snap = await getDocs(
          query(collection(db, 'events'), where('academicYearId', '==', activeYearId), limit(40))
        );
        const rows = snap.docs
          .map((d) => d.data())
          .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
        if (rows.length === 0) {
          showToast('Belum ada agenda pada Kalender Akademik periode aktif.', 'info');
        } else {
          const text = [
            `# Kalender Agenda Akademik TP ${activeYear?.label || '2026/2027'}`,
            ...rows.map((ev) => `- ${formatTanggalID(ev.date)} · ${ev.title}${ev.location ? ` (${ev.location})` : ''}`),
          ].join('\n');
          setForm((prev) => ({
            ...prev,
            title: prev.title || `Kalender Program Akademik TP ${activeYear?.label || '2026/2027'}`,
            category: 'kalender_program',
            docTemplateType: 'Kalender Program',
            content: text,
          }));
          showToast(`${rows.length} agenda berhasil ditarik dari Kalender Akademik.`, 'sukses');
        }
      } else {
        const snap = await getDocs(
          query(collection(db, 'programs'), where('academicYearId', '==', activeYearId), limit(30))
        );
        const rows = snap.docs.map((d) => d.data());
        if (rows.length === 0) {
          showToast('Belum ada data Program Kerja pada periode aktif.', 'info');
        } else {
          const text = [
            `# Ringkasan Program Kerja Akademik TP ${activeYear?.label || '2026/2027'}`,
            ...rows.map(
              (pr) =>
                `## ${pr.name}\n- Jadwal: ${pr.scheduleStart || '-'} s.d. ${pr.scheduleEnd || '-'}\n- Sasaran: ${pr.targetAudience || '-'}\n- Tujuan: ${pr.objective || '-'}\n`
            ),
          ].join('\n');
          setForm((prev) => ({
            ...prev,
            title: prev.title || `Ringkasan Program Kerja TP ${activeYear?.label || '2026/2027'}`,
            category: 'kalender_program',
            docTemplateType: 'Kalender Program',
            content: text,
          }));
          showToast(`${rows.length} program berhasil ditarik dari Program Kerja.`, 'sukses');
        }
      }
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setPullingContext(false);
    }
  };

  const handleAiAssist = async (action: AiAction) => {
    if (!aiPrompt.trim() && !form.content.trim()) {
      showToast('Tuliskan instruksi atau isi dokumen terlebih dahulu.', 'error');
      return;
    }
    setAiLoading(true);
    try {
      const res = await callLenteraAi({
        prompt:
          aiPrompt.trim() ||
          `Susun atau sempurnakan dokumen "${form.title || form.docTemplateType}" agar rapi, santun, dan siap diunduh masyarakat sekolah.`,
        action,
        mode: aiMode,
        moduleContext: `Pusat Unduhan · ${form.docTemplateType}`,
        academicYear: activeYear?.label || '2026/2027',
        semester: activeSemester?.name || 'Semester 1',
        attachedSources: form.content.trim() || undefined,
      });
      setForm((prev) => ({ ...prev, content: res.text }));
      showToast('Draf dokumen berhasil diperbarui oleh Asisten AI.', 'sukses');
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const syncPublicMirror = async (
    id: string,
    payload: Omit<DownloadItem, 'id' | 'createdAt' | 'updatedAt' | 'academicYearId' | 'semesterId' | 'authorName'>
  ) => {
    const pubRef = doc(db, 'public_downloads', id);
    if (payload.status === 'diterbitkan') {
      const existing = await getDoc(pubRef);
      const baseData = {
        title: payload.title.slice(0, 200),
        description: (payload.description || '').slice(0, 1000),
        category: payload.category,
        sourceType: payload.sourceType,
        storageMechanism: payload.storageMechanism || 'tautan_eksternal',
        url: (payload.url || '').slice(0, 1000),
        externalId: (payload.externalId || '').slice(0, 128),
        fileName: (payload.fileName || '').slice(0, 200),
        mimeType: (payload.mimeType || '').slice(0, 120),
        sizeBytes: payload.sizeBytes || 0,
        fileDataUrl: (payload.fileDataUrl || '').slice(0, 850000),
        content: (payload.content || '').slice(0, 40000),
        docTemplateType: (payload.docTemplateType || '').slice(0, 80),
        academicYearLabel: activeYear?.label || '2026/2027',
        authorUnit: 'Bidang Akademik SMP Negeri 97 Jakarta',
      };
      if (existing.exists()) {
        await updateDoc(pubRef, baseData);
      } else {
        await setDoc(pubRef, {
          ...baseData,
          status: 'diterbitkan',
          publishedAt: serverTimestamp(),
          ownerId: firebaseUser!.uid,
        });
      }
    } else {
      await deleteDoc(pubRef).catch(() => undefined);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile || !activeYearId || !activeSemesterId) return;
    if (!form.title.trim()) {
      showToast('Judul item wajib diisi.', 'error');
      return;
    }
    if (form.sourceType === 'upload' && !form.fileDataUrl) {
      showToast('Pilih berkas lokal terlebih dahulu (maks. 600 KB) atau gunakan tab Tautan Eksternal.', 'error');
      return;
    }
    if (['gdrive', 'youtube', 'url'].includes(form.sourceType) && !/^https:\/\//i.test(form.url.trim())) {
      showToast('Masukkan tautan eksternal yang diawali https://', 'error');
      return;
    }
    if (form.sourceType === 'ai_doc' && !form.content.trim()) {
      showToast('Isi dokumen buatan masih kosong.', 'error');
      return;
    }

    const storageMechanism: DownloadItem['storageMechanism'] =
      form.sourceType === 'upload'
        ? 'internal'
        : form.sourceType === 'ai_doc'
        ? 'dokumen_ai'
        : 'tautan_eksternal';

    const safeStatus: DownloadItem['status'] = canApprove ? form.status : 'draf';

    setSaving(true);
    try {
      const id = editing ? editing.id : generateDocId('dl');
      const commonFields = {
        title: form.title.trim().slice(0, 200),
        description: form.description.trim().slice(0, 1000),
        category: form.category,
        sourceType: form.sourceType,
        storageMechanism,
        url: form.url.trim().slice(0, 1000),
        externalId: form.externalId.slice(0, 128),
        fileName: form.fileName.slice(0, 200),
        mimeType: form.mimeType.slice(0, 120),
        sizeBytes: Number(form.sizeBytes || 0),
        fileDataUrl: form.sourceType === 'upload' ? form.fileDataUrl : '',
        content: form.sourceType === 'ai_doc' ? form.content.slice(0, 40000) : '',
        docTemplateType: form.docTemplateType.slice(0, 80),
        status: safeStatus,
      };

      if (editing) {
        await updateDoc(doc(db, 'download_items', id), {
          ...commonFields,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'download_items', id), {
          ...commonFields,
          authorName: profile.displayName || profile.email,
          academicYearId: activeYearId,
          semesterId: activeSemesterId,
          ownerId: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (canApprove) {
        await syncPublicMirror(id, { ...commonFields, ownerId: firebaseUser.uid });
      }

      await logActivity(
        editing ? 'memperbarui item Pusat Unduhan' : 'menambahkan item Pusat Unduhan',
        'Pusat Unduhan',
        commonFields.title
      );
      showToast(
        safeStatus === 'diterbitkan'
          ? 'Berhasil disimpan dan tampil di Pusat Unduhan Publik.'
          : 'Berhasil disimpan sebagai draf internal.',
        'sukses'
      );
      setModalOpen(false);
      await loadData();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (item: DownloadItem, nextStatus: DownloadItem['status']) => {
    if (!firebaseUser || !canApprove) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, 'download_items', item.id), {
        title: item.title,
        description: item.description || '',
        category: item.category,
        sourceType: item.sourceType,
        storageMechanism: item.storageMechanism || 'tautan_eksternal',
        url: item.url || '',
        externalId: item.externalId || '',
        fileName: item.fileName || '',
        mimeType: item.mimeType || '',
        sizeBytes: item.sizeBytes || 0,
        fileDataUrl: item.fileDataUrl || '',
        content: item.content || '',
        docTemplateType: item.docTemplateType || '',
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      await syncPublicMirror(item.id, { ...item, status: nextStatus });
      showToast(
        nextStatus === 'diterbitkan'
          ? 'Item kini tampil dan dapat diunduh di halaman publik.'
          : 'Item diturunkan dari halaman publik.',
        nextStatus === 'diterbitkan' ? 'sukses' : 'info'
      );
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
      await deleteDoc(doc(db, 'download_items', deleteTarget.id));
      if (canApprove) {
        await deleteDoc(doc(db, 'public_downloads', deleteTarget.id)).catch(() => undefined);
      }
      showToast('Item dihapus dari Pusat Unduhan.', 'info');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const filtered = items.filter((it) => {
    if (filterCat !== 'semua' && it.category !== filterCat) return false;
    if (filterStatus !== 'semua' && it.status !== filterStatus) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return `${it.title} ${it.description || ''} ${it.fileName || ''}`.toLowerCase().includes(q);
    }
    return true;
  });

  const isExternalGroup = ['gdrive', 'youtube', 'url'].includes(form.sourceType);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pusat Unduhan Publik"
        subtitle="Kelola kalender program, surat edaran, panduan, tautan Google Drive/YouTube, dan dokumen buatan AI yang siap diunduh warga sekolah di halaman publik /unduhan."
        actions={
          canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => openCreate('ai_doc')} className={btnGoldCls}>
                <Sparkles className="w-4 h-4" />
                Buat dengan AI
              </button>
              <button type="button" onClick={() => openCreate('upload')} className={btnPrimaryCls}>
                <Plus className="w-4 h-4" />
                Tambah Unduhan
              </button>
            </div>
          )
        }
      />

      {/* Filter Bar */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari surat edaran, kalender, panduan..."
            className={`${inputCls} pl-9`}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)} className={`${inputCls} w-auto`}>
            <option value="semua">Semua Kategori</option>
            {Object.entries(DOWNLOAD_CATEGORY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className={`${inputCls} w-auto`}>
            <option value="semua">Semua Status</option>
            <option value="diterbitkan">Tampil di Publik</option>
            <option value="draf">Draf Internal</option>
            <option value="diarsipkan">Diarsipkan</option>
          </select>
        </div>
      </div>

      {loading ? (
        <LoadingRows count={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Download className="w-5 h-5" />}
          title="Belum ada berkas atau tautan unduhan"
          description="Unggah berkas (maks. 600 KB), tempel tautan Google Drive/YouTube/URL, atau susun surat edaran & kalender program sendiri dengan bantuan AI."
          action={
            canEdit && (
              <div className="flex flex-wrap justify-center gap-2">
                <button type="button" onClick={() => openCreate('ai_doc')} className={btnGoldCls}>
                  <Sparkles className="w-4 h-4" />
                  Buat Dokumen AI
                </button>
                <button type="button" onClick={() => openCreate('gdrive')} className={btnSecondaryCls}>
                  <Link2 className="w-4 h-4" />
                  Tautkan Drive / YouTube
                </button>
              </div>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((item) => {
            const isOwnerDoc = item.ownerId === firebaseUser?.uid;
            const canModify = canApprove || (canEdit && isOwnerDoc && item.status === 'draf');
            return (
              <div
                key={item.id}
                className="flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] p-5"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="truncate">{DOWNLOAD_CATEGORY_LABELS[item.category] || item.category}</span>
                  <StatusText
                    label={
                      item.status === 'diterbitkan'
                        ? 'Publik'
                        : item.status === 'diarsipkan'
                        ? 'Arsip'
                        : 'Draf'
                    }
                    tone={item.status === 'diterbitkan' ? 'green' : item.status === 'diarsipkan' ? 'neutral' : 'amber'}
                  />
                </div>

                <h3 className="mt-2 text-sm font-bold text-[#0B1F3A] dark:text-white line-clamp-2">
                  {item.title}
                </h3>
                {item.description && (
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                    {item.description}
                  </p>
                )}

                <div className="mt-3 text-[11px] text-slate-400">
                  {DOWNLOAD_SOURCE_LABELS[item.sourceType] || item.sourceType}
                  {item.sizeBytes ? ` · ${formatFileSize(item.sizeBytes)}` : ''} ·{' '}
                  {formatTanggalID(item.updatedAt)}
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {item.sourceType === 'ai_doc' && (
                      <button
                        type="button"
                        onClick={() =>
                          setPdfStudioTarget({
                            title: item.title,
                            subtitle: `${DOWNLOAD_CATEGORY_LABELS[item.category]} · TP ${activeYear?.label || '2026/2027'}`,
                            bodyText: item.content || '',
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md bg-[#FDF9EE] dark:bg-[#C99A2E]/15 text-[#8F6814] dark:text-[#DFB54D] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        PDF
                      </button>
                    )}
                    {item.sourceType === 'upload' && item.fileDataUrl && (
                      <a
                        href={item.fileDataUrl}
                        download={item.fileName || 'dokumen-smp97'}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md bg-slate-100 dark:bg-slate-800 text-[#0B1F3A] dark:text-slate-100"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Unduh
                      </a>
                    )}
                    {['gdrive', 'youtube', 'url'].includes(item.sourceType) && (
                      <button
                        type="button"
                        onClick={() => setPreviewItem(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md bg-slate-100 dark:bg-slate-800 text-[#0B1F3A] dark:text-slate-100 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Buka
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {canApprove && item.status !== 'diterbitkan' && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleTogglePublish(item, 'diterbitkan')}
                        className="p-1.5 rounded text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer"
                        title="Terbitkan ke Pusat Unduhan Publik"
                      >
                        <Globe className="w-4 h-4" />
                      </button>
                    )}
                    {canApprove && item.status === 'diterbitkan' && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleTogglePublish(item, 'diarsipkan')}
                        className="p-1.5 rounded text-slate-500 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer"
                        title="Turunkan dari halaman publik"
                      >
                        <Archive className="w-4 h-4" />
                      </button>
                    )}
                    {canModify && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="p-1.5 rounded text-slate-500 hover:text-[#0B1F3A] dark:hover:text-white cursor-pointer"
                          title="Sunting"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="p-1.5 rounded text-slate-500 hover:text-red-600 cursor-pointer"
                          title="Hapus"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Sunting Item Pusat Unduhan' : 'Tambah Item Pusat Unduhan'}
        subtitle="Pilih sumber berkas: unggah lokal, tautkan Google Drive/YouTube/URL, atau susun dokumen sendiri dengan bantuan AI."
        size="xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {/* Source Selector */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setForm((p) => ({ ...p, sourceType: 'upload' }))}
              className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                form.sourceType === 'upload'
                  ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white dark:border-[#C99A2E] dark:bg-[#C99A2E] dark:text-[#061224]'
                  : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <FileUp className="w-4 h-4" />
              Unggah File
            </button>
            <button
              type="button"
              onClick={() => setForm((p) => ({ ...p, sourceType: isExternalGroup ? p.sourceType : 'gdrive' }))}
              className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                isExternalGroup
                  ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white dark:border-[#C99A2E] dark:bg-[#C99A2E] dark:text-[#061224]'
                  : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Link2 className="w-4 h-4" />
              Drive / YouTube / URL
            </button>
            <button
              type="button"
              onClick={() => setForm((p) => ({ ...p, sourceType: 'ai_doc' }))}
              className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                form.sourceType === 'ai_doc'
                  ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white dark:border-[#C99A2E] dark:bg-[#C99A2E] dark:text-[#061224]'
                  : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              Buat dengan AI
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className={labelCls}>Judul Dokumen / Materi *</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Contoh: Kalender Program Akademik Semester 1 TP 2026/2027"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Kategori</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as DownloadCategory })}
                className={inputCls}
              >
                {Object.entries(DOWNLOAD_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Visibilitas Publik</label>
              <select
                value={canApprove ? form.status : 'draf'}
                disabled={!canApprove}
                onChange={(e) => setForm({ ...form, status: e.target.value as DownloadItem['status'] })}
                className={inputCls}
              >
                <option value="draf">Draf Internal (Belum Publik)</option>
                {canApprove && <option value="diterbitkan">Tampil di Pusat Unduhan Publik</option>}
                {canApprove && <option value="diarsipkan">Diarsipkan</option>}
              </select>
            </div>
          </div>

          <div>
            <label className={labelCls}>Deskripsi Singkat</label>
            <input
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Penjelasan singkat isi berkas untuk pengunjung..."
              className={inputCls}
            />
          </div>

          {/* MODE: UPLOAD */}
          {form.sourceType === 'upload' && (
            <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-[#0B172A]/70 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  {form.fileName ? (
                    <span>
                      <strong>{form.fileName}</strong> ({formatFileSize(form.sizeBytes)}) siap diunduh langsung.
                    </span>
                  ) : (
                    <span>Pilih file PDF, DOC/X, XLS/X, PPT/X, gambar, atau CSV (maks. 600 KB).</span>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.csv,.txt"
                  className="hidden"
                  onChange={handleFileSelect}
                />
                <button type="button" onClick={() => fileInputRef.current?.click()} className={btnSecondaryCls}>
                  <FileUp className="w-4 h-4" />
                  Pilih Berkas
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Untuk berkas lebih besar dari 600 KB, simpan di Google Drive lalu gunakan tab <strong>Drive / YouTube / URL</strong>.
              </p>
            </div>
          )}

          {/* MODE: EXTERNAL LINK */}
          {isExternalGroup && (
            <div className="space-y-2 p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-[#0B172A]/60">
              <label className={labelCls}>Tautan Google Drive / YouTube / URL HTTPS</label>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={form.url}
                  onChange={(e) => setForm({ ...form, url: e.target.value })}
                  placeholder="https://drive.google.com/... atau https://youtube.com/watch?v=..."
                  className={inputCls}
                />
                <button
                  type="button"
                  disabled={inspecting}
                  onClick={handleInspectUrl}
                  className={btnSecondaryCls}
                >
                  {inspecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
                  Periksa
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Terdeteksi sebagai: <strong>{DOWNLOAD_SOURCE_LABELS[form.sourceType]}</strong>.
                Tautan Drive dibuka langsung sebagai tautan eksternal; video YouTube dapat diputar di halaman publik.
              </p>
            </div>
          )}

          {/* MODE: AI CUSTOM DOCUMENT */}
          {form.sourceType === 'ai_doc' && (
            <div className="space-y-3 p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-[#0B172A]/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <select
                    value={form.docTemplateType}
                    onChange={(e) => {
                      const t = e.target.value;
                      setForm((p) => ({
                        ...p,
                        docTemplateType: t,
                        content: !editing && DOC_TEMPLATES[t] !== undefined ? DOC_TEMPLATES[t] : p.content,
                      }));
                    }}
                    className={`${inputCls} w-auto text-xs`}
                  >
                    {Object.keys(DOC_TEMPLATES).map((k) => (
                      <option key={k} value={k}>
                        Bentuk: {k}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={pullingContext}
                    onClick={() => handlePullSchoolData('kalender')}
                    className="text-xs font-medium text-[#1D3C6A] dark:text-[#DFB54D] hover:underline cursor-pointer"
                  >
                    Tarik Kalender
                  </button>
                  <button
                    type="button"
                    disabled={pullingContext}
                    onClick={() => handlePullSchoolData('program')}
                    className="text-xs font-medium text-[#1D3C6A] dark:text-[#DFB54D] hover:underline cursor-pointer"
                  >
                    Tarik Program
                  </button>
                </div>

                <div className="inline-flex rounded border border-slate-300 dark:border-slate-600 overflow-hidden text-[11px]">
                  <button
                    type="button"
                    onClick={() => setAiMode('cepat')}
                    className={`px-2 py-1 cursor-pointer ${
                      aiMode === 'cepat' ? 'bg-[#0B1F3A] text-white' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Cepat
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiMode('mendalam')}
                    className={`px-2 py-1 cursor-pointer ${
                      aiMode === 'mendalam' ? 'bg-[#0B1F3A] text-white' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Mendalam
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="Contoh: Buatkan surat edaran pelaksanaan Asesmen Sumatif untuk orang tua/wali..."
                  className={inputCls}
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() => handleAiAssist('buatkan')}
                    className={btnGoldCls}
                  >
                    {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    Buatkan
                  </button>
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() => handleAiAssist('perbaiki')}
                    className={btnSecondaryCls}
                  >
                    Perbaiki
                  </button>
                </div>
              </div>

              <textarea
                rows={8}
                value={form.content}
                onChange={(e) => setForm({ ...form, content: e.target.value })}
                placeholder="Gunakan # untuk judul bagian dan - untuk butir daftar. Pengunjung publik akan mengunduh ini dalam format PDF ber-kop SMP Negeri 97 Jakarta."
                className={`${inputCls} font-mono text-xs leading-relaxed`}
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    setPdfStudioTarget({
                      title: form.title.trim() || 'Draf Dokumen Unduhan',
                      subtitle: `${DOWNLOAD_CATEGORY_LABELS[form.category]} · TP ${activeYear?.label || '2026/2027'}`,
                      bodyText: form.content,
                    })
                  }
                  className={btnSecondaryCls}
                >
                  <FilePlus2 className="w-4 h-4" />
                  Pratinjau Kop, TTD & Stempel PDF
                </button>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryCls}>
              Batal
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Menyimpan...' : 'Simpan Item'}
            </button>
          </div>
        </form>
      </Modal>

      {/* External Link / YouTube Preview Modal */}
      <Modal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        title={previewItem?.title || ''}
        subtitle={
          previewItem
            ? `${DOWNLOAD_CATEGORY_LABELS[previewItem.category]} · ${DOWNLOAD_SOURCE_LABELS[previewItem.sourceType]}`
            : ''
        }
        size="lg"
      >
        {previewItem && (
          <div className="space-y-4">
            {previewItem.sourceType === 'youtube' && previewItem.externalId ? (
              <div className="aspect-video w-full rounded-lg overflow-hidden bg-black">
                <iframe
                  src={`https://www.youtube.com/embed/${previewItem.externalId}`}
                  title={previewItem.title}
                  className="w-full h-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            ) : (
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0B172A] text-sm text-slate-700 dark:text-slate-300 space-y-2">
                <p>{previewItem.description || 'Tautan eksternal siap dibuka pada tab baru.'}</p>
                <p className="text-xs text-slate-500 break-all">{previewItem.url}</p>
              </div>
            )}
            <div className="flex justify-end gap-2">
              {previewItem.url && (
                <a
                  href={previewItem.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={btnPrimaryCls}
                >
                  {previewItem.sourceType === 'youtube' ? (
                    <Youtube className="w-4 h-4" />
                  ) : (
                    <ExternalLink className="w-4 h-4" />
                  )}
                  Buka Tautan Asli
                </a>
              )}
            </div>
          </div>
        )}
      </Modal>

      <PdfStudioModal
        open={Boolean(pdfStudioTarget)}
        onClose={() => setPdfStudioTarget(null)}
        title={pdfStudioTarget?.title || ''}
        subtitle={pdfStudioTarget?.subtitle}
        bodyText={pdfStudioTarget?.bodyText}
        settings={pdfSettings}
        onChangeSettings={setPdfSettings}
        onNotify={(msg, type) => showToast(msg, type)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Item Pusat Unduhan?"
        message={`Item "${deleteTarget?.title}" akan dihapus dari daftar internal dan publik.`}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={saving}
      />
    </div>
  );
}
