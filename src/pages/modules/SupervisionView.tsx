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
import { Download, Edit2, Plus, ShieldCheck, Trash2, UserCheck } from 'lucide-react';
import { db, generateDocId, parseFriendlyError } from '../../lib/firebase';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { SupervisionRecord } from '../../types/academic';
import { formatTanggalID, getTodayISO, OBSERVATION_TYPE_LABELS } from '../../lib/format';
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

export function SupervisionView() {
  const { firebaseUser, activeYearId, activeSemesterId, activeYear, activeSemester, isAdmin, canEdit, showToast, logActivity } =
    useWorkspace();
  const [records, setRecords] = useState<SupervisionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SupervisionRecord | null>(null);
  const [deleting, setDeleting] = useState<SupervisionRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    teacherName: '',
    subjectName: '',
    className: '',
    date: getTodayISO(),
    observationType: 'observasi_kelas' as SupervisionRecord['observationType'],
    focusArea: '',
    strengths: '',
    findings: '',
    recommendation: '',
    coachingPlan: '',
    followUpStatus: 'dijadwalkan' as SupervisionRecord['followUpStatus'],
  });

  const loadData = useCallback(async () => {
    if (!firebaseUser || !activeYearId) return;
    setLoading(true);
    try {
      const q = isAdmin
        ? query(collection(db, 'supervisions'), where('academicYearId', '==', activeYearId), limit(100))
        : query(
            collection(db, 'supervisions'),
            where('academicYearId', '==', activeYearId),
            where('ownerId', '==', firebaseUser.uid),
            limit(100)
          );
      const snap = await getDocs(q);
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() } as SupervisionRecord));
      rows.sort((a, b) => b.date.localeCompare(a.date));
      setRecords(rows);
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, activeYearId, isAdmin, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      teacherName: '',
      subjectName: '',
      className: '',
      date: getTodayISO(),
      observationType: 'observasi_kelas',
      focusArea: '',
      strengths: '',
      findings: '',
      recommendation: '',
      coachingPlan: '',
      followUpStatus: 'dijadwalkan',
    });
    setModalOpen(true);
  };

  const openEdit = (r: SupervisionRecord) => {
    setEditing(r);
    setForm({
      teacherName: r.teacherName,
      subjectName: r.subjectName || '',
      className: r.className || '',
      date: r.date,
      observationType: r.observationType,
      focusArea: r.focusArea || '',
      strengths: r.strengths || '',
      findings: r.findings || '',
      recommendation: r.recommendation || '',
      coachingPlan: r.coachingPlan || '',
      followUpStatus: r.followUpStatus,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !form.teacherName.trim()) return;
    setSaving(true);
    try {
      const payload = {
        teacherName: form.teacherName.trim().slice(0, 120),
        subjectName: form.subjectName.trim().slice(0, 120),
        className: form.className.trim().slice(0, 60),
        date: form.date,
        observationType: form.observationType,
        focusArea: form.focusArea.trim().slice(0, 300),
        strengths: form.strengths.trim().slice(0, 2000),
        findings: form.findings.trim().slice(0, 2000),
        recommendation: form.recommendation.trim().slice(0, 2000),
        coachingPlan: form.coachingPlan.trim().slice(0, 2000),
        followUpStatus: form.followUpStatus,
      };
      if (editing) {
        await updateDoc(doc(db, 'supervisions', editing.id), { ...payload, updatedAt: serverTimestamp() });
        await logActivity('Memperbarui pemantauan', 'Pemantauan Guru', payload.teacherName);
        showToast('Catatan pemantauan diperbarui.', 'sukses');
      } else {
        const id = generateDocId('sup');
        await setDoc(doc(db, 'supervisions', id), {
          ...payload,
          academicYearId: activeYearId,
          semesterId: activeSemesterId,
          ownerId: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await logActivity('Menambah pemantauan', 'Pemantauan Guru', payload.teacherName);
        showToast('Catatan pemantauan tersimpan.', 'sukses');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExportPdf = async () => {
    await generateProfessionalPdf({
      title: `Laporan Pemantauan dan Pendampingan Guru — TP ${activeYear?.label || '2026/2027'}`,
      subtitle: `${activeSemester?.name || 'Semester 1'} · Dokumen Internal Terbatas`,
      settings: {
        ...DEFAULT_PDF_SETTINGS,
        orientation: 'landscape',
        academicYearLabel: activeYear?.label || '2026/2027',
      },
      tables: [
        {
          title: 'Rekapitulasi Pemantauan Guru',
          headers: ['Tanggal', 'Nama Guru', 'Mapel / Kelas', 'Jenis', 'Rekomendasi', 'Status'],
          rows: records.map((r) => [
            formatTanggalID(r.date),
            r.teacherName,
            `${r.subjectName || '-'} / ${r.className || '-'}`,
            OBSERVATION_TYPE_LABELS[r.observationType],
            r.recommendation || '-',
            r.followUpStatus,
          ]),
        },
      ],
    });
    showToast('Laporan pemantauan guru diekspor ke PDF.', 'sukses');
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await deleteDoc(doc(db, 'supervisions', deleting.id));
      showToast('Catatan pemantauan dihapus.', 'sukses');
      setDeleting(null);
      await loadData();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pemantauan Guru"
        subtitle="Jadwal supervisi, instrumen observasi kelas, pendampingan, dan tindak lanjut pengembangan guru (akses terbatas)."
        actions={
          <>
            <button type="button" onClick={handleExportPdf} disabled={records.length === 0} className={btnSecondaryCls}>
              <Download className="w-4 h-4" />
              Ekspor PDF
            </button>
            {canEdit && (
              <button type="button" onClick={openCreate} className={btnPrimaryCls}>
                <Plus className="w-4 h-4" />
                Catat Pemantauan
              </button>
            )}
          </>
        }
      />

      <div className="p-4 rounded-xl bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300">
        <ShieldCheck className="w-4 h-4 text-[#C99A2E] shrink-0 mt-0.5" />
        <div>
          <strong>Data Terbatas:</strong> Catatan supervisi individual hanya dapat diakses oleh Pemilik Aplikasi, Admin Akademik, dan pembuat catatan. Data ini tidak pernah ditampilkan di area publik maupun disalin otomatis ke Tahun Pelajaran baru.
        </div>
      </div>

      {loading ? (
        <LoadingRows count={3} />
      ) : records.length === 0 ? (
        <EmptyState
          icon={<UserCheck className="w-5 h-5" />}
          title="Belum ada jadwal atau catatan pemantauan"
          description="Catat observasi kelas, telaah perangkat ajar, sesi pendampingan, atau kegiatan komunitas belajar guru."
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
        <div className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-[#0B172A] text-left text-xs text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3 font-semibold">Tanggal</th>
                <th className="px-4 py-3 font-semibold">Guru & Mapel</th>
                <th className="px-4 py-3 font-semibold">Jenis Kegiatan</th>
                <th className="px-4 py-3 font-semibold">Rekomendasi</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                {canEdit && <th className="px-4 py-3 font-semibold text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {records.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3 text-xs whitespace-nowrap tabular-nums">{formatTanggalID(r.date)}</td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-[#0B1F3A] dark:text-white">{r.teacherName}</div>
                    <div className="text-xs text-slate-500">{r.subjectName || '-'} {r.className ? `· ${r.className}` : ''}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">{OBSERVATION_TYPE_LABELS[r.observationType]}</td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 max-w-xs truncate">{r.recommendation || '-'}</td>
                  <td className="px-4 py-3">
                    <StatusText
                      label={r.followUpStatus === 'selesai' ? 'Selesai' : r.followUpStatus === 'berjalan' ? 'Berjalan' : 'Dijadwalkan'}
                      tone={r.followUpStatus === 'selesai' ? 'green' : r.followUpStatus === 'berjalan' ? 'navy' : 'amber'}
                    />
                  </td>
                  {canEdit && (
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button type="button" onClick={() => openEdit(r)} className="p-1.5 text-slate-500 hover:text-[#0B1F3A] dark:hover:text-white cursor-pointer" aria-label="Ubah">
                        <Edit2 className="w-4 h-4" />
                      </button>
                      {isAdmin && (
                        <button type="button" onClick={() => setDeleting(r)} className="p-1.5 text-slate-500 hover:text-red-600 cursor-pointer" aria-label="Hapus">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Perbarui Pemantauan Guru' : 'Catat Pemantauan Guru'} size="xl">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Nama Guru *</label>
              <input required value={form.teacherName} onChange={(e) => setForm({ ...form, teacherName: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Mata Pelajaran</label>
              <input value={form.subjectName} onChange={(e) => setForm({ ...form, subjectName: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Kelas</label>
              <input value={form.className} onChange={(e) => setForm({ ...form, className: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Tanggal *</label>
              <input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Jenis Pemantauan</label>
              <select value={form.observationType} onChange={(e) => setForm({ ...form, observationType: e.target.value as SupervisionRecord['observationType'] })} className={inputCls}>
                {Object.entries(OBSERVATION_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Status Tindak Lanjut</label>
              <select value={form.followUpStatus} onChange={(e) => setForm({ ...form, followUpStatus: e.target.value as SupervisionRecord['followUpStatus'] })} className={inputCls}>
                <option value="dijadwalkan">Dijadwalkan</option>
                <option value="berjalan">Berjalan</option>
                <option value="selesai">Selesai</option>
              </select>
            </div>
          </div>
          <div>
            <label className={labelCls}>Fokus Pengamatan</label>
            <input value={form.focusArea} onChange={(e) => setForm({ ...form, focusArea: e.target.value })} className={inputCls} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Praktik Baik / Kekuatan</label>
              <textarea rows={3} value={form.strengths} onChange={(e) => setForm({ ...form, strengths: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Catatan Temuan</label>
              <textarea rows={3} value={form.findings} onChange={(e) => setForm({ ...form, findings: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Rekomendasi</label>
              <textarea rows={3} value={form.recommendation} onChange={(e) => setForm({ ...form, recommendation: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Rencana Pendampingan / Tindak Lanjut</label>
              <textarea rows={3} value={form.coachingPlan} onChange={(e) => setForm({ ...form, coachingPlan: e.target.value })} className={inputCls} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryCls}>Batal</button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>{saving ? 'Menyimpan...' : 'Simpan Catatan'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Hapus Catatan Pemantauan"
        message={`Hapus catatan pemantauan untuk ${deleting?.teacherName}?`}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
