import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { BarChart3, Download, ShieldCheck, Sparkles, Trash2, Upload } from 'lucide-react';
import { db, generateDocId, parseFriendlyError } from '../../lib/firebase';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { AssessmentClassStat, AssessmentRecord } from '../../types/academic';
import { formatAngka, formatTanggalID, getTodayISO } from '../../lib/format';
import { computeNumericStats, exportRowsToExcel, parseExcelFile, ParsedWorkbook } from '../../lib/excelHelper';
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

const ASSESSMENT_LABELS: Record<string, string> = {
  formatif: 'Formatif',
  sumatif: 'Sumatif',
  asas: 'ASAS',
  tka: 'TKA',
};

export function AssessmentView() {
  const { firebaseUser, profile, activeYearId, activeSemesterId, activeYear, activeSemester, isAdmin, canEdit, showToast, logActivity, openAiDrawer } =
    useWorkspace();

  const [records, setRecords] = useState<AssessmentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [importOpen, setImportOpen] = useState(false);
  const [deleting, setDeleting] = useState<AssessmentRecord | null>(null);

  // Real Excel import state
  const fileRef = useRef<HTMLInputElement>(null);
  const [workbook, setWorkbook] = useState<ParsedWorkbook | null>(null);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [scoreCol, setScoreCol] = useState('');
  const [classCol, setClassCol] = useState('');
  const [saving, setSaving] = useState(false);

  const [meta, setMeta] = useState({
    title: '',
    assessmentType: 'sumatif' as AssessmentRecord['assessmentType'],
    subjectName: '',
    gradeLevel: 'VII',
    date: getTodayISO(),
    kkm: 75,
    evaluationNotes: '',
    followUpPlan: '',
  });

  const loadData = useCallback(async () => {
    if (!firebaseUser || !activeYearId) return;
    setLoading(true);
    try {
      const q = isAdmin
        ? query(collection(db, 'assessments'), where('academicYearId', '==', activeYearId), limit(60))
        : query(
            collection(db, 'assessments'),
            where('academicYearId', '==', activeYearId),
            where('ownerId', '==', firebaseUser.uid),
            limit(60)
          );
      const snap = await getDocs(q);
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() } as AssessmentRecord));
      rows.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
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

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseExcelFile(file);
      setWorkbook(parsed);
      const firstSheet = parsed.sheetNames[0] || '';
      setSelectedSheet(firstSheet);
      const cols = parsed.sheets[firstSheet]?.[0] ? Object.keys(parsed.sheets[firstSheet][0]) : [];
      const guessedScore = cols.find((c) => /nilai|skor|score|hasil/i.test(c)) || cols[0] || '';
      const guessedClass = cols.find((c) => /kelas|rombel|class/i.test(c)) || '';
      setScoreCol(guessedScore);
      setClassCol(guessedClass);
      setMeta((prev) => ({ ...prev, title: prev.title || file.name.replace(/\.(xlsx|xls|csv)$/i, '') }));
    } catch {
      showToast('Gagal membaca file Excel. Pastikan format .xlsx, .xls, atau .csv valid.', 'error');
    }
  };

  const handleSaveImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !workbook || !selectedSheet || !scoreCol) {
      showToast('Pilih file Excel, lembar kerja, dan kolom nilai terlebih dahulu.', 'error');
      return;
    }

    const rows = workbook.sheets[selectedSheet] || [];
    const scores: number[] = [];
    const byClass = new Map<string, number[]>();

    for (const r of rows) {
      const raw = r[scoreCol];
      const num = typeof raw === 'number' ? raw : Number(String(raw ?? '').replace(',', '.'));
      if (Number.isNaN(num) || !Number.isFinite(num)) continue;
      scores.push(num);
      const cls = classCol && r[classCol] ? String(r[classCol]).trim() : 'Umum';
      if (!byClass.has(cls)) byClass.set(cls, []);
      byClass.get(cls)!.push(num);
    }

    if (scores.length === 0) {
      showToast('Tidak ditemukan nilai angka yang valid pada kolom tersebut.', 'error');
      return;
    }

    const stats = computeNumericStats(scores);
    const kkmVal = Number(meta.kkm) || 75;
    const passed = scores.filter((s) => s >= kkmVal).length;
    const masteryRate = Number(((passed / scores.length) * 100).toFixed(1));

    const classBreakdown: AssessmentClassStat[] = Array.from(byClass.entries())
      .slice(0, 30)
      .map(([className, arr]) => {
        const st = computeNumericStats(arr);
        const clsPass = arr.filter((v) => v >= kkmVal).length;
        return {
          className,
          count: arr.length,
          average: st.mean,
          masteryRate: Number(((clsPass / arr.length) * 100).toFixed(1)),
        };
      });

    setSaving(true);
    try {
      const id = generateDocId('asm');
      await setDoc(doc(db, 'assessments', id), {
        title: meta.title.trim().slice(0, 200),
        assessmentType: meta.assessmentType,
        subjectName: meta.subjectName.trim().slice(0, 120) || 'Umum',
        gradeLevel: meta.gradeLevel,
        date: meta.date,
        sourceFileName: workbook.fileName.slice(0, 200),
        uploadedByName: profile?.displayName || profile?.email || '',
        totalMurid: scores.length,
        kkm: kkmVal,
        averageScore: stats.mean,
        highestScore: stats.max,
        lowestScore: stats.min,
        masteryRate,
        classBreakdown,
        evaluationNotes: meta.evaluationNotes.trim().slice(0, 2500),
        followUpPlan: meta.followUpPlan.trim().slice(0, 2500),
        academicYearId: activeYearId,
        semesterId: activeSemesterId,
        ownerId: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logActivity('Mengimpor asesmen', 'Asesmen & Evaluasi', meta.title);
      showToast(`Analisis asesmen dari ${scores.length} data murid berhasil disimpan.`, 'sukses');
      setImportOpen(false);
      setWorkbook(null);
      await loadData();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    exportRowsToExcel(
      records.map((r) => ({
        Judul: r.title,
        Jenis: ASSESSMENT_LABELS[r.assessmentType] || r.assessmentType,
        'Mata Pelajaran': r.subjectName,
        Jenjang: r.gradeLevel,
        Tanggal: r.date || '',
        'Sumber File': r.sourceFileName || '',
        Pengunggah: r.uploadedByName || '',
        'Jumlah Murid': r.totalMurid ?? 0,
        KKTP: r.kkm ?? 0,
        'Rata-rata': r.averageScore ?? 0,
        Tertinggi: r.highestScore ?? 0,
        Terendah: r.lowestScore ?? 0,
        'Ketuntasan (%)': r.masteryRate ?? 0,
      })),
      'Asesmen',
      `rekap-asesmen-smpn97-${activeYear?.label?.replace('/', '-') || '2026'}.xlsx`
    );
    showToast('Rekap asesmen diekspor ke Excel.', 'sukses');
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await deleteDoc(doc(db, 'assessments', deleting.id));
      showToast('Data asesmen dihapus.', 'sukses');
      setDeleting(null);
      await loadData();
    } catch (err) {
      showToast(parseFriendlyError(err), 'error');
    }
  };

  const sheetCols =
    workbook && selectedSheet && workbook.sheets[selectedSheet]?.[0]
      ? Object.keys(workbook.sheets[selectedSheet][0])
      : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Asesmen dan Evaluasi"
        subtitle="Impor data asesmen asli dari Excel (Formatif, Sumatif, ASAS, TKA) untuk analisis statistik, ketuntasan belajar, dan tindak lanjut."
        actions={
          <>
            <button type="button" onClick={handleExport} disabled={records.length === 0} className={btnSecondaryCls}>
              <Download className="w-4 h-4" />
              Ekspor Excel
            </button>
            {canEdit && (
              <button type="button" onClick={() => setImportOpen(true)} className={btnPrimaryCls}>
                <Upload className="w-4 h-4" />
                Impor Excel Asesmen
              </button>
            )}
          </>
        }
      />

      <div className="p-4 rounded-xl bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300">
        <ShieldCheck className="w-4 h-4 text-[#C99A2E] shrink-0 mt-0.5" />
        <div>
          <strong>Perlindungan Data Asesmen:</strong> Akses hasil asesmen dibatasi khusus sesuai kewenangan. Aplikasi tidak mengarang nilai murid; seluruh angka statistik dihitung langsung dari berkas Excel yang Anda unggah beserta metadata pengunggah dan waktu impor.
        </div>
      </div>

      {loading ? (
        <LoadingRows count={3} />
      ) : records.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="w-5 h-5" />}
          title="Belum ada data asesmen pada periode ini"
          description="Unggah file Excel nilai asli untuk menghitung rata-rata, nilai tertinggi/terendah, serta persentase ketuntasan belajar per kelas."
          action={
            canEdit && (
              <button type="button" onClick={() => setImportOpen(true)} className={btnPrimaryCls}>
                <Upload className="w-4 h-4" />
                Impor File Excel
              </button>
            )
          }
        />
      ) : (
        <div className="space-y-5">
          {records.map((rec) => (
            <article key={rec.id} className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="text-xs text-[#8F6814] dark:text-[#DFB54D] font-semibold">
                    {ASSESSMENT_LABELS[rec.assessmentType]} · {rec.subjectName} · Kelas {rec.gradeLevel}
                  </div>
                  <h3 className="text-lg font-bold text-[#0B1F3A] dark:text-white mt-0.5">{rec.title}</h3>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Sumber: {rec.sourceFileName || '-'} · Pengunggah: {rec.uploadedByName || '-'} · {formatTanggalID(rec.date)}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      openAiDrawer(
                        'Asesmen dan Evaluasi',
                        `Judul: ${rec.title}\nJenis: ${ASSESSMENT_LABELS[rec.assessmentType]}\nMapel: ${rec.subjectName} (Kelas ${rec.gradeLevel})\nSumber: ${rec.sourceFileName}\nJumlah Murid: ${rec.totalMurid}\nKKTP: ${rec.kkm}\nRata-rata: ${rec.averageScore}, Tertinggi: ${rec.highestScore}, Terendah: ${rec.lowestScore}, Ketuntasan: ${rec.masteryRate}%\nRincian Kelas: ${(rec.classBreakdown || []).map((c) => `${c.className}: rata-rata ${c.average} (tuntas ${c.masteryRate}%)`).join('; ')}`
                      )
                    }
                    className={btnSecondaryCls}
                  >
                    <Sparkles className="w-4 h-4 text-[#C99A2E]" />
                    Analisis AI
                  </button>
                  {canEdit && (
                    <button type="button" onClick={() => setDeleting(rec)} className="p-2 text-slate-500 hover:text-red-600 cursor-pointer" aria-label="Hapus asesmen">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 py-4 border-b border-slate-100 dark:border-slate-800 text-xs">
                <div><div className="text-slate-500">Jumlah Murid</div><div className="text-lg font-bold text-[#0B1F3A] dark:text-white tabular-nums">{formatAngka(rec.totalMurid)}</div></div>
                <div><div className="text-slate-500">Rata-rata</div><div className="text-lg font-bold text-[#0B1F3A] dark:text-white tabular-nums">{formatAngka(rec.averageScore, 1)}</div></div>
                <div><div className="text-slate-500">Ketuntasan (≥ {rec.kkm})</div><div className="text-lg font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">{formatAngka(rec.masteryRate, 1)}%</div></div>
                <div><div className="text-slate-500">Tertinggi</div><div className="text-lg font-bold text-[#0B1F3A] dark:text-white tabular-nums">{formatAngka(rec.highestScore, 1)}</div></div>
                <div><div className="text-slate-500">Terendah</div><div className="text-lg font-bold text-[#0B1F3A] dark:text-white tabular-nums">{formatAngka(rec.lowestScore, 1)}</div></div>
              </div>

              {rec.classBreakdown && rec.classBreakdown.length > 0 && (
                <div className="mt-4 h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={rec.classBreakdown} margin={{ top: 8, right: 12, left: -16, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                      <XAxis dataKey="className" tick={{ fontSize: 11, fill: '#64748B' }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                      <Tooltip />
                      <Bar dataKey="average" name="Rata-rata" fill="#0B1F3A" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="masteryRate" name="Ketuntasan %" fill="#C99A2E" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {/* Excel Import Modal */}
      <Modal open={importOpen} onClose={() => setImportOpen(false)} title="Impor Data Asesmen dari Excel" size="lg">
        <form onSubmit={handleSaveImport} className="space-y-4">
          <div className="p-4 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl text-center">
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={handleFileChange} className="hidden" />
            <button type="button" onClick={() => fileRef.current?.click()} className={btnSecondaryCls}>
              <Upload className="w-4 h-4" />
              {workbook ? `Ganti File (${workbook.fileName})` : 'Pilih File Excel (.xlsx / .csv)'}
            </button>
            <p className="mt-2 text-xs text-slate-500">
              Data diproses langsung di peramban dan disimpan ringkasan statistiknya tanpa mengarang nilai.
            </p>
          </div>

          {workbook && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-slate-50 dark:bg-[#0B172A]">
              <div>
                <label className={labelCls}>Lembar Kerja (Sheet)</label>
                <select value={selectedSheet} onChange={(e) => setSelectedSheet(e.target.value)} className={inputCls}>
                  {workbook.sheetNames.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>Kolom Nilai *</label>
                <select value={scoreCol} onChange={(e) => setScoreCol(e.target.value)} className={inputCls}>
                  {sheetCols.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>Kolom Kelas (Opsional)</label>
                <select value={classCol} onChange={(e) => setClassCol(e.target.value)} className={inputCls}>
                  <option value="">Tidak dikelompokkan</option>
                  {sheetCols.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className={labelCls}>Judul Asesmen *</label>
              <input required value={meta.title} onChange={(e) => setMeta({ ...meta, title: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Jenis Asesmen</label>
              <select value={meta.assessmentType} onChange={(e) => setMeta({ ...meta, assessmentType: e.target.value as AssessmentRecord['assessmentType'] })} className={inputCls}>
                {Object.entries(ASSESSMENT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Mata Pelajaran *</label>
              <input required value={meta.subjectName} onChange={(e) => setMeta({ ...meta, subjectName: e.target.value })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Jenjang</label>
              <select value={meta.gradeLevel} onChange={(e) => setMeta({ ...meta, gradeLevel: e.target.value })} className={inputCls}>
                <option value="VII">Kelas VII</option>
                <option value="VIII">Kelas VIII</option>
                <option value="IX">Kelas IX</option>
                <option value="VII-IX">Semua Jenjang</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Batas Ketuntasan (KKTP)</label>
              <input type="number" min={0} max={100} value={meta.kkm} onChange={(e) => setMeta({ ...meta, kkm: Number(e.target.value) })} className={inputCls} />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setImportOpen(false)} className={btnSecondaryCls}>Batal</button>
            <button type="submit" disabled={saving || !workbook} className={btnPrimaryCls}>
              {saving ? 'Memproses...' : 'Simpan Hasil Analisis'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Hapus Data Asesmen"
        message={`Hapus rekaman asesmen "${deleting?.title}"?`}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
