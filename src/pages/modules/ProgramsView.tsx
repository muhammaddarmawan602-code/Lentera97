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
import { ClipboardCheck, Download, Edit2, Plus, Sparkles, Trash2 } from 'lucide-react';
import { db, generateDocId, parseFriendlyError } from '../../lib/firebase';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { AcademicProgram, ProgramStatus } from '../../types/academic';
import { formatRupiah, formatTanggalID, PROGRAM_STATUS_LABELS } from '../../lib/format';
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

const STATUS_TONE: Record<ProgramStatus, 'neutral' | 'navy' | 'gold' | 'green' | 'amber' | 'red'> = {
  belum_dimulai: 'neutral',
  sedang_berjalan: 'navy',
  menunggu: 'amber',
  selesai: 'green',
  ditunda: 'gold',
  dibatalkan: 'red',
};

export function ProgramsView() {
  const { firebaseUser, activeYearId, activeSemesterId, activeYear, activeSemester, canEdit, showToast, logActivity, openAiDrawer } =
    useWorkspace();

  const [programs, setPrograms] = useState<AcademicProgram[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'kartu' | 'tabel' | 'papan'>('kartu');
  const [statusFilter, setStatusFilter] = useState<string>('semua');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AcademicProgram | null>(null);
  const [deleting, setDeleting] = useState<AcademicProgram | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '',
    background: '',
    objective: '',
    targetAudience: '',
    indicators: '',
    targetValue: '',
    scheduleStart: '',
    scheduleEnd: '',
    picName: '',
    budget: 0,
    status: 'belum_dimulai' as ProgramStatus,
    progress: 0,
    challenges: '',
    solutions: '',
    evaluation: '',
    followUp: '',
  });

  const loadPrograms = useCallback(async () => {
    if (!activeYearId) return;
    setLoading(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'programs'), where('academicYearId', '==', activeYearId), limit(100))
      );
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() } as AcademicProgram));
      rows.sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
      setPrograms(rows);
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [activeYearId, showToast]);

  useEffect(() => {
    loadPrograms();
  }, [loadPrograms]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      background: '',
      objective: '',
      targetAudience: '',
      indicators: '',
      targetValue: '',
      scheduleStart: '',
      scheduleEnd: '',
      picName: '',
      budget: 0,
      status: 'belum_dimulai',
      progress: 0,
      challenges: '',
      solutions: '',
      evaluation: '',
      followUp: '',
    });
    setModalOpen(true);
  };

  const openEdit = (p: AcademicProgram) => {
    setEditing(p);
    setForm({
      name: p.name,
      background: p.background || '',
      objective: p.objective || '',
      targetAudience: p.targetAudience || '',
      indicators: p.indicators || '',
      targetValue: p.targetValue || '',
      scheduleStart: p.scheduleStart || '',
      scheduleEnd: p.scheduleEnd || '',
      picName: p.picName || '',
      budget: p.budget || 0,
      status: p.status,
      progress: p.progress,
      challenges: p.challenges || '',
      solutions: p.solutions || '',
      evaluation: p.evaluation || '',
      followUp: p.followUp || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !form.name.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim().slice(0, 200),
        background: form.background.trim().slice(0, 2000),
        objective: form.objective.trim().slice(0, 1500),
        targetAudience: form.targetAudience.trim().slice(0, 300),
        indicators: form.indicators.trim().slice(0, 1500),
        targetValue: form.targetValue.trim().slice(0, 500),
        scheduleStart: form.scheduleStart,
        scheduleEnd: form.scheduleEnd,
        picName: form.picName.trim().slice(0, 120),
        budget: Number(form.budget) || 0,
        status: form.status,
        progress: Math.max(0, Math.min(100, Number(form.progress) || 0)),
        challenges: form.challenges.trim().slice(0, 1500),
        solutions: form.solutions.trim().slice(0, 1500),
        evaluation: form.evaluation.trim().slice(0, 2000),
        followUp: form.followUp.trim().slice(0, 1500),
      };

      if (editing) {
        await updateDoc(doc(db, 'programs', editing.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        await logActivity('Memperbarui program', 'Program Kerja', payload.name);
        showToast('Program kerja diperbarui.', 'sukses');
      } else {
        const id = generateDocId('prg');
        await setDoc(doc(db, 'programs', id), {
          ...payload,
          linkedFileIds: [],
          academicYearId: activeYearId,
          semesterId: activeSemesterId,
          ownerId: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await logActivity('Membuat program', 'Program Kerja', payload.name);
        showToast('Program kerja baru berhasil ditambahkan.', 'sukses');
      }
      setModalOpen(false);
      await loadPrograms();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await deleteDoc(doc(db, 'programs', deleting.id));
      await logActivity('Menghapus program', 'Program Kerja', deleting.name);
      showToast('Program kerja dihapus.', 'sukses');
      setDeleting(null);
      await loadPrograms();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    }
  };

  const handleExportPdf = async () => {
    await generateProfessionalPdf({
      title: `Rekapitulasi Program Kerja Akademik — TP ${activeYear?.label || '2026/2027'}`,
      subtitle: `${activeSemester?.name || 'Semester 1'} · Total ${programs.length} program`,
      settings: {
        ...DEFAULT_PDF_SETTINGS,
        orientation: 'landscape',
        academicYearLabel: activeYear?.label || '2026/2027',
      },
      tables: [
        {
          title: 'Daftar Program Kerja dan Ketercapaian',
          headers: ['Program Kerja', 'Penanggung Jawab', 'Jadwal', 'Anggaran', 'Status', 'Progres'],
          rows: programs.map((p) => [
            p.name,
            p.picName || '-',
            `${formatTanggalID(p.scheduleStart)} s.d. ${formatTanggalID(p.scheduleEnd)}`,
            formatRupiah(p.budget),
            PROGRAM_STATUS_LABELS[p.status] || p.status,
            `${p.progress}%`,
          ]),
        },
      ],
    });
    showToast('Rekap Program Kerja diekspor ke PDF.', 'sukses');
  };

  const filtered =
    statusFilter === 'semua' ? programs : programs.filter((p) => p.status === statusFilter);

  const askAiAboutProgram = (p: AcademicProgram) => {
    const ctx = [
      `Nama Program: ${p.name}`,
      `Status: ${PROGRAM_STATUS_LABELS[p.status]} (${p.progress}%)`,
      `Penanggung Jawab: ${p.picName || '-'}`,
      `Tujuan: ${p.objective || '-'}`,
      `Target & Indikator: ${p.targetValue || '-'} / ${p.indicators || '-'}`,
      `Anggaran: ${formatRupiah(p.budget)}`,
      `Kendala: ${p.challenges || '-'}`,
      `Solusi: ${p.solutions || '-'}`,
      `Evaluasi: ${p.evaluation || '-'}`,
    ].join('\n');
    openAiDrawer('Program Kerja', ctx);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Program Kerja"
        subtitle={`Pengelolaan target, progres, evaluasi, dan tindak lanjut program akademik TP ${activeYear?.label || '2026/2027'}.`}
        actions={
          <>
            <button type="button" onClick={handleExportPdf} disabled={programs.length === 0} className={btnSecondaryCls}>
              <Download className="w-4 h-4" />
              Ekspor PDF
            </button>
            {canEdit && (
              <button type="button" onClick={openCreate} className={btnPrimaryCls}>
                <Plus className="w-4 h-4" />
                Buat Program Kerja
              </button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
          {([
            { id: 'kartu', label: 'Kartu' },
            { id: 'tabel', label: 'Tabel' },
            { id: 'papan', label: 'Papan Status' },
          ] as const).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setViewMode(m.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                viewMode === m.id
                  ? 'bg-white dark:bg-[#0B1F3A] text-[#0B1F3A] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter status program"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="text-xs font-medium px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1E36] text-slate-700 dark:text-slate-200"
        >
          <option value="semua">Semua Status ({programs.length})</option>
          {Object.entries(PROGRAM_STATUS_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingRows count={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="w-5 h-5" />}
          title="Belum ada program kerja"
          description="Mulai rencanakan program kerja akademik beserta indikator keberhasilan, jadwal, anggaran, dan rencana evaluasi."
          action={
            canEdit && (
              <button type="button" onClick={openCreate} className={btnPrimaryCls}>
                <Plus className="w-4 h-4" />
                Buat Program Pertama
              </button>
            )
          }
        />
      ) : viewMode === 'kartu' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((p) => (
            <article key={p.id} className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <StatusText label={PROGRAM_STATUS_LABELS[p.status]} tone={STATUS_TONE[p.status]} />
                <span className="text-xs font-mono font-semibold text-[#0B1F3A] dark:text-white tabular-nums">
                  {p.progress}%
                </span>
              </div>
              <h3 className="mt-2 text-base font-bold text-[#0B1F3A] dark:text-white">{p.name}</h3>
              <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 line-clamp-2 flex-1">
                {p.objective || p.background || 'Belum ada uraian tujuan.'}
              </p>

              <div className="mt-4 w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div className="h-full bg-[#C99A2E] rounded-full" style={{ width: `${p.progress}%` }} />
              </div>

              <div className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                PJ: {p.picName || '-'} · {p.budget ? formatRupiah(p.budget) : 'Tanpa anggaran'}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => askAiAboutProgram(p)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#8F6814] dark:text-[#DFB54D] hover:underline cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Analisis AI
                </button>
                {canEdit && (
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => openEdit(p)} className="p-1.5 text-slate-500 hover:text-[#0B1F3A] dark:hover:text-white cursor-pointer" aria-label="Ubah program">
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button type="button" onClick={() => setDeleting(p)} className="p-1.5 text-slate-500 hover:text-red-600 cursor-pointer" aria-label="Hapus program">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : viewMode === 'tabel' ? (
        <div className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-[#0B172A] text-left text-xs text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3 font-semibold">Nama Program</th>
                <th className="px-4 py-3 font-semibold">PJ</th>
                <th className="px-4 py-3 font-semibold text-right">Anggaran</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Progres</th>
                <th className="px-4 py-3 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3 font-semibold text-[#0B1F3A] dark:text-white">{p.name}</td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">{p.picName || '-'}</td>
                  <td className="px-4 py-3 text-xs text-right tabular-nums text-slate-700 dark:text-slate-300">{formatRupiah(p.budget)}</td>
                  <td className="px-4 py-3"><StatusText label={PROGRAM_STATUS_LABELS[p.status]} tone={STATUS_TONE[p.status]} /></td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">{p.progress}%</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button type="button" onClick={() => askAiAboutProgram(p)} className="p-1.5 text-[#8F6814] dark:text-[#DFB54D] cursor-pointer" aria-label="Analisis AI">
                      <Sparkles className="w-4 h-4" />
                    </button>
                    {canEdit && (
                      <>
                        <button type="button" onClick={() => openEdit(p)} className="p-1.5 text-slate-500 hover:text-[#0B1F3A] dark:hover:text-white cursor-pointer" aria-label="Ubah">
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => setDeleting(p)} className="p-1.5 text-slate-500 hover:text-red-600 cursor-pointer" aria-label="Hapus">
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
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 overflow-x-auto">
          {(['belum_dimulai', 'sedang_berjalan', 'menunggu', 'selesai'] as ProgramStatus[]).map((st) => {
            const col = filtered.filter((p) => p.status === st);
            return (
              <div key={st} className="bg-slate-100/80 dark:bg-[#0B172A] rounded-xl p-3.5 min-h-[260px]">
                <div className="flex items-center justify-between mb-3 px-1">
                  <span className="text-xs font-bold text-[#0B1F3A] dark:text-white">{PROGRAM_STATUS_LABELS[st]}</span>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">{col.length}</span>
                </div>
                <div className="space-y-2.5">
                  {col.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => openEdit(p)}
                      className="w-full text-left bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-lg p-3 hover:border-[#C99A2E] cursor-pointer"
                    >
                      <div className="text-xs font-semibold text-[#0B1F3A] dark:text-white">{p.name}</div>
                      <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                        <span>{p.picName || '-'}</span>
                        <span className="font-mono tabular-nums">{p.progress}%</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Program Form Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Perbarui Program Kerja' : 'Buat Program Kerja Baru'} size="xl">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className={labelCls}>Nama Program Kerja *</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ProgramStatus })} className={inputCls}>
                {Object.entries(PROGRAM_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Persentase Progres ({form.progress}%)</label>
              <input type="range" min={0} max={100} value={form.progress} onChange={(e) => setForm({ ...form, progress: Number(e.target.value) })} className="w-full accent-[#C99A2E] mt-2" />
            </div>
            <div>
              <label className={labelCls}>Penanggung Jawab</label>
              <input value={form.picName} onChange={(e) => setForm({ ...form, picName: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Anggaran (Rp)</label>
              <input type="number" min={0} value={form.budget} onChange={(e) => setForm({ ...form, budget: Number(e.target.value) })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Tanggal Mulai</label>
              <input type="date" value={form.scheduleStart} onChange={(e) => setForm({ ...form, scheduleStart: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Tanggal Selesai</label>
              <input type="date" value={form.scheduleEnd} onChange={(e) => setForm({ ...form, scheduleEnd: e.target.value })} className={inputCls} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Latar Belakang</label>
              <textarea rows={2} value={form.background} onChange={(e) => setForm({ ...form, background: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Tujuan Program</label>
              <textarea rows={2} value={form.objective} onChange={(e) => setForm({ ...form, objective: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Target & Indikator Keberhasilan</label>
              <textarea rows={2} value={form.indicators} onChange={(e) => setForm({ ...form, indicators: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Sasaran</label>
              <textarea rows={2} value={form.targetAudience} onChange={(e) => setForm({ ...form, targetAudience: e.target.value })} className={inputCls} placeholder="Contoh: Seluruh murid kelas VII–IX" />
            </div>
            <div>
              <label className={labelCls}>Kendala</label>
              <textarea rows={2} value={form.challenges} onChange={(e) => setForm({ ...form, challenges: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Solusi</label>
              <textarea rows={2} value={form.solutions} onChange={(e) => setForm({ ...form, solutions: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Evaluasi</label>
              <textarea rows={2} value={form.evaluation} onChange={(e) => setForm({ ...form, evaluation: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Rencana Tindak Lanjut</label>
              <textarea rows={2} value={form.followUp} onChange={(e) => setForm({ ...form, followUp: e.target.value })} className={inputCls} />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryCls}>Batal</button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>{saving ? 'Menyimpan...' : 'Simpan Program'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Hapus Program Kerja"
        message={`Hapus program kerja "${deleting?.name}"? Tindakan ini tidak dapat dibatalkan.`}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
