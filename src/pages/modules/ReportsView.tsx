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
import { Download, Edit2, Eye, FileCheck2, FileText, Plus, Printer, Sparkles, Trash2 } from 'lucide-react';
import { db, generateDocId, parseFriendlyError } from '../../lib/firebase';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { DocumentWorkflowStatus, PdfExportSettings, ReportDocument } from '../../types/academic';
import { formatTanggalID, REPORT_STATUS_LABELS } from '../../lib/format';
import { loadSavedPdfSettings } from '../../lib/pdfGenerator';
import { PdfStudioModal } from '../../components/PdfStudioModal';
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

const REPORT_TYPES = [
  'Laporan Program Kerja',
  'Laporan Kegiatan',
  'Laporan Evaluasi',
  'Laporan Semester',
  'Laporan Tahunan',
  'Laporan Asesmen',
  'Laporan Pemantauan',
  'Laporan Tindak Lanjut',
  'Rekapitulasi Akademik',
  'Notulen Rapat',
  'Surat / Undangan',
];

const REPORT_TEMPLATES: Record<string, string> = {
  'Laporan Program Kerja':
    '# 1. Pendahuluan\nUraikan latar belakang dan dasar pelaksanaan program kerja.\n\n# 2. Tujuan dan Sasaran\nJelaskan tujuan utama dan sasaran kegiatan.\n\n# 3. Pelaksanaan dan Capaian\nTuliskan realisasi kegiatan, jadwal, dan indikator keberhasilan.\n\n# 4. Kendala dan Solusi\nUraikan hambatan yang ditemui serta langkah penyelesaian.\n\n# 5. Evaluasi dan Tindak Lanjut\nBerikan kesimpulan evaluasi serta rencana peningkatan berikutnya.',
  'Notulen Rapat':
    '# Informasi Rapat\nHari/Tanggal:\nWaktu:\nTempat:\nPimpinan Rapat:\nPeserta:\n\n# Pembahasan Utama\n1. \n2. \n\n# Keputusan dan Arahan\n1. \n\n# Tindak Lanjut\n- Penanggung jawab & tenggat:',
  'Surat / Undangan':
    'Nomor: \nLampiran: -\nPerihal: Undangan Rapat Koordinasi Akademik\n\nYth. Bapak/Ibu Guru dan Tenaga Kependidikan\nSMP Negeri 97 Jakarta\n\nDengan hormat,\nSehubungan dengan agenda akademik Tahun Pelajaran berjalan, kami mengundang Bapak/Ibu untuk hadir pada:\n\nHari/Tanggal:\nWaktu:\nTempat:\n\nDemikian undangan ini disampaikan. Atas perhatian dan kehadirannya diucapkan terima kasih.',
};

export function ReportsView({ mode = 'laporan' }: { mode?: 'laporan' | 'persetujuan' }) {
  const { firebaseUser, profile, activeYearId, activeSemesterId, activeYear, activeSemester, canEdit, canApprove, showToast, logActivity, openAiDrawer } =
    useWorkspace();

  const [reports, setReports] = useState<ReportDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState(mode === 'persetujuan' ? 'diajukan' : 'semua');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<ReportDocument | null>(null);
  const [deleting, setDeleting] = useState<ReportDocument | null>(null);
  const [saving, setSaving] = useState(false);
  const [pdfPreviewTarget, setPdfPreviewTarget] = useState<{
    title: string;
    subtitle: string;
    bodyText: string;
  } | null>(null);

  const [form, setForm] = useState({
    title: '',
    reportType: REPORT_TYPES[0],
    content: REPORT_TEMPLATES['Laporan Program Kerja'],
    dataSources: '',
    status: 'draf' as DocumentWorkflowStatus,
    reviewNotes: '',
  });

  const [pdfSettings, setPdfSettings] = useState<PdfExportSettings>(() =>
    loadSavedPdfSettings(activeYear?.label || '2026/2027')
  );

  useEffect(() => {
    setPdfSettings((prev) => ({ ...prev, academicYearLabel: activeYear?.label || '2026/2027' }));
  }, [activeYear?.label]);

  const loadData = useCallback(async () => {
    if (!activeYearId) return;
    setLoading(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'reports'), where('academicYearId', '==', activeYearId), limit(100))
      );
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() } as ReportDocument));
      rows.sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
      setReports(rows);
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
      reportType: REPORT_TYPES[0],
      content: REPORT_TEMPLATES['Laporan Program Kerja'],
      dataSources: `TP ${activeYear?.label || '2026/2027'} · ${activeSemester?.name || 'Semester 1'}`,
      status: 'draf',
      reviewNotes: '',
    });
    setEditorOpen(true);
  };

  const openEdit = (r: ReportDocument) => {
    setEditing(r);
    setForm({
      title: r.title,
      reportType: r.reportType,
      content: r.content,
      dataSources: r.dataSources || '',
      status: r.status,
      reviewNotes: r.reviewNotes || '',
    });
    setEditorOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !form.title.trim()) return;
    setSaving(true);
    try {
      if (editing) {
        const updatePayload: Record<string, unknown> = {
          title: form.title.trim().slice(0, 250),
          reportType: form.reportType,
          content: form.content.slice(0, 30000),
          dataSources: form.dataSources.slice(0, 1000),
          status: form.status,
          paperSize: pdfSettings.paperSize,
          orientation: pdfSettings.orientation,
          updatedAt: serverTimestamp(),
        };
        if (canApprove) {
          updatePayload.reviewNotes = form.reviewNotes.slice(0, 2000);
          if (form.status === 'disetujui' || form.status === 'diterbitkan') {
            updatePayload.approvedByName = profile?.displayName || profile?.email || '';
          }
        }
        await updateDoc(doc(db, 'reports', editing.id), updatePayload);
        await logActivity(`Memperbarui dokumen (${form.status})`, 'Studio Laporan', form.title);
        showToast('Dokumen diperbarui.', 'sukses');
      } else {
        const id = generateDocId('rpt');
        await setDoc(doc(db, 'reports', id), {
          title: form.title.trim().slice(0, 250),
          reportType: form.reportType,
          content: form.content.slice(0, 30000),
          dataSources: form.dataSources.slice(0, 1000),
          status: form.status === 'diajukan' ? 'diajukan' : 'draf',
          paperSize: pdfSettings.paperSize,
          orientation: pdfSettings.orientation,
          academicYearId: activeYearId,
          semesterId: activeSemesterId,
          ownerId: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await logActivity('Membuat draf laporan', 'Studio Laporan', form.title);
        showToast('Draf laporan berhasil disimpan.', 'sukses');
      }
      setEditorOpen(false);
      await loadData();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickTransition = async (r: ReportDocument, nextStatus: DocumentWorkflowStatus) => {
    try {
      const data: Record<string, unknown> = { status: nextStatus, updatedAt: serverTimestamp() };
      if (canApprove && (nextStatus === 'disetujui' || nextStatus === 'diterbitkan')) {
        data.approvedByName = profile?.displayName || profile?.email || '';
      }
      await updateDoc(doc(db, 'reports', r.id), data);
      await logActivity(`Status dokumen -> ${REPORT_STATUS_LABELS[nextStatus]}`, 'Persetujuan Dokumen', r.title);
      showToast(`Status diubah menjadi ${REPORT_STATUS_LABELS[nextStatus]}.`, 'sukses');
      await loadData();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    }
  };

  const openPdfStudioForReport = (r: ReportDocument) => {
    setPdfPreviewTarget({
      title: r.title,
      subtitle: `${r.reportType} · Status: ${REPORT_STATUS_LABELS[r.status]} · ${activeSemester?.name || 'Semester 1'}`,
      bodyText: r.content,
    });
  };

  const openKopTemplateStudio = () => {
    setPdfPreviewTarget({
      title: 'Contoh Laporan Koordinasi Akademik',
      subtitle: `Pratinjau Kop Surat · Tahun Pelajaran ${activeYear?.label || '2026/2027'} · ${activeSemester?.name || 'Semester 1'}`,
      bodyText: REPORT_TEMPLATES['Laporan Program Kerja'],
    });
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await deleteDoc(doc(db, 'reports', deleting.id));
      showToast('Dokumen dihapus.', 'sukses');
      setDeleting(null);
      await loadData();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    }
  };

  const filtered = statusFilter === 'semua' ? reports : reports.filter((r) => r.status === statusFilter);

  return (
    <div className="space-y-6">
      <PageHeader
        title={mode === 'persetujuan' ? 'Persetujuan Dokumen' : 'Studio Laporan & PDF'}
        subtitle={
          mode === 'persetujuan'
            ? 'Alur pemeriksaan resmi dari Draf hingga Disetujui, Diterbitkan, dan Diarsipkan. AI tidak pernah menerbitkan dokumen secara otomatis.'
            : 'Susun laporan resmi dengan bantuan Asisten AI, ajukan persetujuan, dan ekspor menjadi PDF profesional (A4/A3/F4/Letter/Khusus, margin mm, nomor halaman).'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={openKopTemplateStudio} className={btnSecondaryCls}>
              <Printer className="w-4 h-4" />
              Kop Surat & Pratinjau
            </button>
            {canEdit && (
              <button type="button" onClick={openCreate} className={btnPrimaryCls}>
                <Plus className="w-4 h-4" />
                Buat Laporan Baru
              </button>
            )}
          </div>
        }
      />

      <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg w-fit">
        {['semua', 'draf', 'diajukan', 'pemeriksaan', 'revisi', 'disetujui', 'diterbitkan', 'diarsipkan'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
              statusFilter === st
                ? 'bg-white dark:bg-[#0B1F3A] text-[#0B1F3A] dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {st === 'semua' ? 'Semua' : REPORT_STATUS_LABELS[st]}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingRows count={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={mode === 'persetujuan' ? <FileCheck2 className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
          title="Belum ada dokumen pada status ini"
          description="Buat laporan baru menggunakan template siap pakai atau susun bersama Asisten AI Lentera."
          action={
            canEdit && (
              <button type="button" onClick={openCreate} className={btnPrimaryCls}>
                <Plus className="w-4 h-4" />
                Buat Laporan Pertama
              </button>
            )
          }
        />
      ) : (
        <div className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-[#0B172A] text-left text-xs text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3 font-semibold">Judul Dokumen</th>
                <th className="px-4 py-3 font-semibold">Jenis</th>
                <th className="px-4 py-3 font-semibold">Status Alur</th>
                <th className="px-4 py-3 font-semibold">Diperbarui</th>
                <th className="px-4 py-3 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-[#0B1F3A] dark:text-white">{r.title}</div>
                    {r.approvedByName && <div className="text-[11px] text-emerald-700 dark:text-emerald-400">Disetujui: {r.approvedByName}</div>}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">{r.reportType}</td>
                  <td className="px-4 py-3">
                    <StatusText
                      label={REPORT_STATUS_LABELS[r.status] || r.status}
                      tone={r.status === 'disetujui' || r.status === 'diterbitkan' ? 'green' : r.status === 'revisi' ? 'red' : r.status === 'diajukan' || r.status === 'pemeriksaan' ? 'amber' : 'navy'}
                    />
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                    {formatTanggalID(r.updatedAt)}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                    {canApprove && r.status === 'diajukan' && (
                      <button
                        type="button"
                        onClick={() => handleQuickTransition(r, 'disetujui')}
                        className="px-2.5 py-1 text-[11px] font-semibold rounded bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                      >
                        Setujui
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openPdfStudioForReport(r)}
                      className="p-1.5 text-[#0B1F3A] dark:text-[#DFB54D] hover:opacity-75 cursor-pointer"
                      aria-label="Pratinjau & Cetak PDF"
                      title="Pratinjau Cetak, Kop Surat & Unduh PDF"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    {canEdit && (
                      <>
                        <button type="button" onClick={() => openEdit(r)} className="p-1.5 text-slate-500 hover:text-[#0B1F3A] dark:hover:text-white cursor-pointer" aria-label="Sunting">
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => setDeleting(r)} className="p-1.5 text-slate-500 hover:text-red-600 cursor-pointer" aria-label="Hapus">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Report Editor Modal */}
      <Modal open={editorOpen} onClose={() => setEditorOpen(false)} title={editing ? 'Sunting Laporan' : 'Buat Laporan Baru'} size="xl">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className={labelCls}>Judul Dokumen *</label>
              <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Jenis Laporan / Template</label>
              <select
                value={form.reportType}
                onChange={(e) => {
                  const t = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    reportType: t,
                    content: !editing && REPORT_TEMPLATES[t] ? REPORT_TEMPLATES[t] : prev.content,
                  }));
                }}
                className={inputCls}
              >
                {REPORT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Status Persetujuan</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as DocumentWorkflowStatus })} className={inputCls}>
                {canApprove ? (
                  Object.entries(REPORT_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)
                ) : (
                  <>
                    <option value="draf">Draf</option>
                    <option value="diajukan">Ajukan Pemeriksaan</option>
                  </>
                )}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <label className={labelCls}>Isi Dokumen</label>
            <button
              type="button"
              onClick={() =>
                openAiDrawer('Studio Laporan', `Jenis: ${form.reportType}\nJudul: ${form.title}\nIsi saat ini:\n${form.content}`, (aiText) => {
                  setForm((prev) => ({ ...prev, content: aiText }));
                })
              }
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8F6814] dark:text-[#DFB54D] hover:underline cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Susun / Perbaiki dengan Asisten AI
            </button>
          </div>
          <textarea
            rows={12}
            value={form.content}
            onChange={(e) => setForm({ ...form, content: e.target.value })}
            className={`${inputCls} font-mono text-xs leading-relaxed`}
          />

          <div>
            <label className={labelCls}>Sumber Data & Referensi</label>
            <input value={form.dataSources} onChange={(e) => setForm({ ...form, dataSources: e.target.value })} className={inputCls} />
          </div>

          {canApprove && (
            <div>
              <label className={labelCls}>Catatan Pemeriksaan / Revisi</label>
              <textarea rows={2} value={form.reviewNotes} onChange={(e) => setForm({ ...form, reviewNotes: e.target.value })} className={inputCls} />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() =>
                setPdfPreviewTarget({
                  title: form.title.trim() || 'Draf Laporan Akademik',
                  subtitle: `${form.reportType} · Status: ${REPORT_STATUS_LABELS[form.status]} · ${activeSemester?.name || 'Semester 1'}`,
                  bodyText: form.content,
                })
              }
              className={btnSecondaryCls}
            >
              <Eye className="w-4 h-4" />
              Pratinjau & Cetak PDF
            </button>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setEditorOpen(false)} className={btnSecondaryCls}>Batal</button>
              <button type="submit" disabled={saving} className={btnPrimaryCls}>{saving ? 'Menyimpan...' : 'Simpan Dokumen'}</button>
            </div>
          </div>
        </form>
      </Modal>

      <PdfStudioModal
        open={Boolean(pdfPreviewTarget)}
        onClose={() => setPdfPreviewTarget(null)}
        title={pdfPreviewTarget?.title || ''}
        subtitle={pdfPreviewTarget?.subtitle}
        bodyText={pdfPreviewTarget?.bodyText}
        settings={pdfSettings}
        onChangeSettings={setPdfSettings}
        onNotify={(msg, type) => showToast(msg, type)}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Hapus Dokumen"
        message={`Hapus dokumen "${deleting?.title}"?`}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
