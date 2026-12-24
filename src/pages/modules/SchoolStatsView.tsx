import React, { useEffect, useMemo, useState } from 'react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BookOpen,
  Building2,
  Download,
  ExternalLink,
  FileSignature,
  Globe,
  GraduationCap,
  Layers,
  Loader2,
  MapPin,
  Pencil,
  Users,
  Wifi,
  Zap,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import {
  formatTanggalID,
  HERO_CAMPUS_URL,
  LITERASI_LAB_URL,
  SAINS_DIGITAL_URL,
} from '../../lib/format';
import {
  DEFAULT_SCHOOL_STATS,
  exportSchoolStatsPdf,
  KEMENDIKDASMEN_PROFILE_URL,
  normalizeSchoolStats,
  SCHOOL_STATS_DOC_ID,
} from '../../lib/schoolStatsData';
import { loadSavedPdfSettings } from '../../lib/pdfGenerator';
import { PdfExportSettings, SchoolStats } from '../../types/academic';
import { PdfStudioModal } from '../../components/PdfStudioModal';
import {
  btnGoldCls,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
  labelCls,
  Modal,
  PageHeader,
} from '../../components/ui/Primitives';

export function SchoolStatsView() {
  const { isOwner, isAdmin, profile, activeYear, showToast, logActivity } = useWorkspace();
  const canManageStats = isOwner || isAdmin;

  const [stats, setStats] = useState<SchoolStats>(DEFAULT_SCHOOL_STATS);
  const [hasSavedDoc, setHasSavedDoc] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState<SchoolStats>(DEFAULT_SCHOOL_STATS);

  const [pdfStudioOpen, setPdfStudioOpen] = useState(false);
  const [pdfSettings, setPdfSettings] = useState<PdfExportSettings>(() =>
    loadSavedPdfSettings(activeYear?.label || '2026/2027')
  );

  useEffect(() => {
    let cancelled = false;
    async function loadStats() {
      setLoading(true);
      try {
        const snap = await getDoc(doc(db, 'school_stats', SCHOOL_STATS_DOC_ID));
        if (!cancelled) {
          if (snap.exists()) {
            setStats(normalizeSchoolStats({ id: snap.id, ...(snap.data() as Partial<SchoolStats>) }));
            setHasSavedDoc(true);
          } else {
            setStats(DEFAULT_SCHOOL_STATS);
            setHasSavedDoc(false);
          }
        }
      } catch {
        if (!cancelled) {
          setStats(DEFAULT_SCHOOL_STATS);
          setHasSavedDoc(false);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadStats();
    return () => {
      cancelled = true;
    };
  }, []);

  const genderData = useMemo(
    () => [
      { name: 'Laki-laki', value: stats.maleStudents, color: '#0B1F3A' },
      { name: 'Perempuan', value: stats.femaleStudents, color: '#C99A2E' },
    ],
    [stats.maleStudents, stats.femaleStudents]
  );

  const facilityData = useMemo(
    () => [
      { name: 'R. Kelas', jumlah: stats.classrooms, fill: '#0B1F3A' },
      { name: 'Rombel', jumlah: stats.rombel, fill: '#1E40AF' },
      { name: 'Lab', jumlah: stats.labs, fill: '#C99A2E' },
      { name: 'Perpus', jumlah: stats.libraries, fill: '#0F766E' },
    ],
    [stats.classrooms, stats.rombel, stats.labs, stats.libraries]
  );

  const gradeData = useMemo(
    () => [
      { name: 'Kelas VII', jumlah: stats.grade7Students || 0, fill: '#0B1F3A' },
      { name: 'Kelas VIII', jumlah: stats.grade8Students || 0, fill: '#1E40AF' },
      { name: 'Kelas IX', jumlah: stats.grade9Students || 0, fill: '#C99A2E' },
    ],
    [stats.grade7Students, stats.grade8Students, stats.grade9Students]
  );

  const hasGradeBreakdown =
    (stats.grade7Students || 0) + (stats.grade8Students || 0) + (stats.grade9Students || 0) > 0;

  const teacherRatio = stats.teachers > 0 ? (stats.totalStudents / stats.teachers).toFixed(1) : '-';
  const rombelRatio = stats.rombel > 0 ? (stats.totalStudents / stats.rombel).toFixed(1) : '-';
  const genderTotal = Math.max(1, stats.maleStudents + stats.femaleStudents);
  const malePct = Math.round((stats.maleStudents / genderTotal) * 100);
  const femalePct = 100 - malePct;

  const openEdit = () => {
    setForm({ ...stats });
    setEditOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageStats) return;
    setSaving(true);
    try {
      const normalized = normalizeSchoolStats(form);
      // Omit `id` because firestore.rules checks strict keys with hasOnly()
      const payload = {
        schoolName: normalized.schoolName.trim() || 'SMP NEGERI 97 JAKARTA',
        npsn: normalized.npsn.trim() || '20103586',
        status: normalized.status.trim() || 'Negeri',
        accreditation: normalized.accreditation.trim() || 'A',
        curriculum: normalized.curriculum.trim() || 'Kurikulum Merdeka',
        scheduleType: (normalized.scheduleType || '').trim(),
        address: (normalized.address || '').trim(),
        district: (normalized.district || '').trim(),
        city: (normalized.city || '').trim(),
        province: (normalized.province || '').trim(),
        postalCode: (normalized.postalCode || '').trim(),
        sourceUrl: (normalized.sourceUrl || KEMENDIKDASMEN_PROFILE_URL).trim(),
        lastSourceLabel: 'Diperbarui melalui Lentera Akademik 97',
        totalStudents: normalized.totalStudents,
        maleStudents: normalized.maleStudents,
        femaleStudents: normalized.femaleStudents,
        grade7Students: normalized.grade7Students || 0,
        grade8Students: normalized.grade8Students || 0,
        grade9Students: normalized.grade9Students || 0,
        teachers: normalized.teachers,
        staff: normalized.staff,
        rombel: normalized.rombel,
        classrooms: normalized.classrooms,
        labs: normalized.labs,
        libraries: normalized.libraries,
        landAreaSqm: normalized.landAreaSqm || 0,
        electricPowerVa: normalized.electricPowerVa || 0,
        internetType: (normalized.internetType || '').trim(),
        notes: (normalized.notes || '').trim(),
        updatedByName: profile?.displayName || 'Admin Akademik',
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'school_stats', SCHOOL_STATS_DOC_ID), payload);
      setStats({
        ...normalized,
        lastSourceLabel: payload.lastSourceLabel,
        updatedByName: payload.updatedByName,
      });
      setHasSavedDoc(true);
      setEditOpen(false);
      showToast('Data statistik sekolah berhasil disimpan dan diperbarui di area publik.', 'sukses');
      await logActivity('Memperbarui', 'Statistik Sekolah', normalized.schoolName);
    } catch {
      showToast('Gagal menyimpan data statistik sekolah.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      await exportSchoolStatsPdf(stats, pdfSettings);
      showToast('PDF Profil & Statistik Sekolah berhasil diunduh.', 'sukses');
    } catch {
      showToast('Gagal membuat PDF statistik sekolah.', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const statsSummaryBody = [
    `# Identitas Satuan Pendidikan`,
    `- Nama Sekolah: ${stats.schoolName}`,
    `- NPSN: ${stats.npsn} | Status: ${stats.status} | Akreditasi: ${stats.accreditation}`,
    `- Kurikulum: ${stats.curriculum} | Waktu: ${stats.scheduleType || '-'}`,
    `- Alamat: ${[stats.address, stats.district, stats.city, stats.province, stats.postalCode].filter(Boolean).join(', ')}`,
    ``,
    `# Ringkasan Data Murid, Guru & Sarpras`,
    `- Total Murid: ${stats.totalStudents} (${stats.maleStudents} Laki-laki, ${stats.femaleStudents} Perempuan)`,
    hasGradeBreakdown
      ? `- Sebaran per Tingkat: Kelas VII ${stats.grade7Students}, Kelas VIII ${stats.grade8Students}, Kelas IX ${stats.grade9Students}`
      : `- Sebaran per Tingkat: Belum dirinci`,
    `- Pendidik (Guru): ${stats.teachers} orang | Tenaga Kependidikan: ${stats.staff > 0 ? `${stats.staff} orang` : 'Belum diisi'}`,
    `- Rombongan Belajar: ${stats.rombel} | Ruang Kelas: ${stats.classrooms} | Lab: ${stats.labs} | Perpustakaan: ${stats.libraries}`,
    `- Luas Tanah: ${stats.landAreaSqm ? `${stats.landAreaSqm.toLocaleString('id-ID')} m²` : '-'} | Listrik: ${stats.electricPowerVa ? `${stats.electricPowerVa.toLocaleString('id-ID')} VA` : '-'} | Internet: ${stats.internetType || '-'}`,
    stats.notes ? `\n# Catatan\n${stats.notes}` : '',
  ]
    .filter((l) => l !== undefined)
    .join('\n');

  if (loading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin" />
        Memuat data statistik sekolah...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Data Statistik Sekolah"
        subtitle="Profil satuan pendidikan, visualisasi jumlah murid, pendidik, dan sarana prasarana SMP Negeri 97 Jakarta yang terhubung ke halaman publik."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPdfStudioOpen(true)}
              className={btnSecondaryCls}
            >
              <FileSignature className="w-4 h-4" />
              Atur Kop, TTD &amp; Stempel
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={exportingPdf}
              className={btnGoldCls}
            >
              {exportingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              Unduh PDF Statistik
            </button>
            {canManageStats && (
              <button type="button" onClick={openEdit} className={btnPrimaryCls}>
                <Pencil className="w-4 h-4" />
                Edit Data
              </button>
            )}
          </div>
        }
      />

      {!hasSavedDoc && (
        <div className="rounded-xl border border-[#C99A2E]/40 bg-[#FDF9EE] dark:bg-[#C99A2E]/10 px-4 py-3 text-xs text-[#7A5910] dark:text-[#DFB54D] leading-relaxed">
          Data awal diambil dari profil publik Kemendikdasmen (NPSN {stats.npsn}). Tenaga kependidikan serta rincian murid per tingkat kelas (VII/VIII/IX) masih kosong agar tidak menampilkan perkiraan — silakan klik <strong>Edit Data</strong> untuk melengkapi dan menyimpan.
        </div>
      )}

      {/* Campus Hero Card */}
      <div className="relative rounded-2xl overflow-hidden bg-[#0B1F3A] text-white border border-slate-200 dark:border-slate-800">
        <img
          src={HERO_CAMPUS_URL}
          alt="Lingkungan gedung belajar SMP Negeri 97 Jakarta"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#061224]/95 via-[#0B1F3A]/85 to-[#0B1F3A]/55" />
        <div className="relative p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="text-xs font-semibold text-[#DFB54D] tracking-wide">
              NPSN {stats.npsn} · {stats.status} · Akreditasi {stats.accreditation}
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              {stats.schoolName}
            </h2>
            <p className="text-sm text-slate-200 flex items-start gap-2 leading-relaxed">
              <MapPin className="w-4 h-4 shrink-0 mt-0.5 text-[#DFB54D]" />
              <span>
                {[stats.address, stats.district, stats.city, stats.province, stats.postalCode]
                  .filter(Boolean)
                  .join(', ')}
              </span>
            </p>
            <div className="text-xs text-slate-300 pt-1">
              {stats.curriculum} · {stats.scheduleType || 'Sehari Penuh / 5 hari'}
              {stats.updatedAt ? ` · Diperbarui ${formatTanggalID(stats.updatedAt)}` : ''}
            </div>
          </div>

          <a
            href={stats.sourceUrl || KEMENDIKDASMEN_PROFILE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/25 text-xs font-semibold text-white transition-colors shrink-0 self-start lg:self-end"
          >
            <Globe className="w-4 h-4" />
            Rujukan Kemendikdasmen
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Total Murid</span>
            <GraduationCap className="w-4 h-4 text-[#C99A2E]" />
          </div>
          <div className="mt-2 text-3xl font-bold text-[#0B1F3A] dark:text-white tabular-nums">
            {stats.totalStudents.toLocaleString('id-ID')}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {stats.maleStudents} L · {stats.femaleStudents} P
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Pendidik (Guru)</span>
            <Users className="w-4 h-4 text-[#C99A2E]" />
          </div>
          <div className="mt-2 text-3xl font-bold text-[#0B1F3A] dark:text-white tabular-nums">
            {stats.teachers}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {stats.staff > 0 ? `+ ${stats.staff} tenaga kependidikan` : 'Tendik belum diisi'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Rombongan Belajar</span>
            <Layers className="w-4 h-4 text-[#C99A2E]" />
          </div>
          <div className="mt-2 text-3xl font-bold text-[#0B1F3A] dark:text-white tabular-nums">
            {stats.rombel}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Rata-rata {rombelRatio} murid/rombel
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Rasio Murid : Guru</span>
            <Building2 className="w-4 h-4 text-[#C99A2E]" />
          </div>
          <div className="mt-2 text-3xl font-bold text-[#0B1F3A] dark:text-white tabular-nums">
            {teacherRatio}:1
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {stats.classrooms} ruang kelas tersedia
          </div>
        </div>
      </div>

      {/* Interactive Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Gender Donut */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] p-6">
          <h3 className="text-base font-bold text-[#0B1F3A] dark:text-white">
            Komposisi Murid Berdasarkan Jenis Kelamin
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Proporsi murid laki-laki dan perempuan aktif
          </p>
          <div className="h-[230px] mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={genderData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={88}
                  paddingAngle={2}
                >
                  {genderData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value) => [`${value} murid`, 'Jumlah']}
                  contentStyle={{ borderRadius: 8, fontSize: 12 }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
            <div className="flex items-center gap-2.5">
              <span className="w-3 h-3 rounded-sm bg-[#0B1F3A] shrink-0" />
              <div>
                <div className="font-semibold text-[#0B1F3A] dark:text-white">Laki-laki</div>
                <div className="text-slate-500 tabular-nums">
                  {stats.maleStudents} murid ({malePct}%)
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="w-3 h-3 rounded-sm bg-[#C99A2E] shrink-0" />
              <div>
                <div className="font-semibold text-[#0B1F3A] dark:text-white">Perempuan</div>
                <div className="text-slate-500 tabular-nums">
                  {stats.femaleStudents} murid ({femalePct}%)
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Facility Bar Chart */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] p-6">
          <h3 className="text-base font-bold text-[#0B1F3A] dark:text-white">
            Sarana &amp; Prasarana Utama
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Jumlah ruang kelas, rombongan belajar, laboratorium, dan perpustakaan
          </p>
          <div className="h-[265px] mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={facilityData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(value) => [`${value}`, 'Jumlah']}
                  contentStyle={{ borderRadius: 8, fontSize: 12 }}
                />
                <Bar dataKey="jumlah" radius={[6, 6, 0, 0]} maxBarSize={58}>
                  {facilityData.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Grade Distribution + Editorial Photo Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] p-6 flex flex-col">
          <h3 className="text-base font-bold text-[#0B1F3A] dark:text-white">
            Distribusi Murid per Tingkat Kelas
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Kelas VII, VIII, dan IX sesuai data rombongan belajar terbaru
          </p>

          {hasGradeBreakdown ? (
            <div className="h-[220px] mt-4 flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={gradeData} margin={{ top: 10, right: 8, left: -14, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(value) => [`${value} murid`, 'Jumlah']}
                    contentStyle={{ borderRadius: 8, fontSize: 12 }}
                  />
                  <Bar dataKey="jumlah" radius={[6, 6, 0, 0]} maxBarSize={54}>
                    {gradeData.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex-1 mt-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 flex flex-col items-center justify-center text-center">
              <BookOpen className="w-7 h-7 text-slate-400 mb-2" />
              <p className="text-sm font-semibold text-[#0B1F3A] dark:text-white">
                Rincian Kelas VII / VIII / IX Belum Diisi
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
                Masukkan jumlah murid per jenjang melalui tombol Edit Data agar grafik distribusi tampil otomatis di sini dan di PDF.
              </p>
              {canManageStats && (
                <button
                  type="button"
                  onClick={openEdit}
                  className="mt-3 text-xs font-semibold text-[#0B1F3A] dark:text-[#DFB54D] hover:underline cursor-pointer"
                >
                  Lengkapi rincian sekarang
                </button>
              )}
            </div>
          )}
        </div>

        {/* Visual Campus & Infrastructure Cards */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] overflow-hidden flex flex-col">
            <div className="aspect-[16/10] bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <img
                src={LITERASI_LAB_URL}
                alt="Perpustakaan dan ruang literasi SMP Negeri 97 Jakarta"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-4 flex-1 flex flex-col justify-between">
              <div>
                <div className="text-xs font-semibold text-[#8F6814] dark:text-[#DFB54D]">
                  Lahan &amp; Literasi
                </div>
                <div className="mt-1 text-lg font-bold text-[#0B1F3A] dark:text-white tabular-nums">
                  {stats.landAreaSqm ? `${stats.landAreaSqm.toLocaleString('id-ID')} m²` : '-'}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Luas lahan sekolah dengan {stats.libraries} perpustakaan dan {stats.classrooms} ruang belajar.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] overflow-hidden flex flex-col">
            <div className="aspect-[16/10] bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <img
                src={SAINS_DIGITAL_URL}
                alt="Laboratorium sains dan fasilitas digital SMP Negeri 97 Jakarta"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-4 flex-1 flex flex-col justify-between space-y-2">
              <div>
                <div className="text-xs font-semibold text-[#8F6814] dark:text-[#DFB54D]">
                  Utilitas &amp; Laboratorium
                </div>
                <div className="mt-1 text-lg font-bold text-[#0B1F3A] dark:text-white tabular-nums">
                  {stats.labs} Laboratorium
                </div>
              </div>
              <div className="flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-300 pt-1 border-t border-slate-100 dark:border-slate-800">
                <span className="inline-flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5 text-[#C99A2E]" />
                  {stats.electricPowerVa ? `${stats.electricPowerVa.toLocaleString('id-ID')} VA` : '-'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Wifi className="w-3.5 h-3.5 text-[#C99A2E]" />
                  {stats.internetType || '-'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Edit Modal (Owner / Admin) */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Perbarui Data Statistik Sekolah"
        subtitle="Perubahan akan langsung memperbarui grafik di ruang kerja internal, halaman publik, dan ekspor PDF."
        size="xl"
      >
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <label className={labelCls}>Nama Satuan Pendidikan</label>
              <input
                value={form.schoolName}
                onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
                className={inputCls}
                required
              />
            </div>
            <div>
              <label className={labelCls}>NPSN</label>
              <input
                value={form.npsn}
                onChange={(e) => setForm({ ...form, npsn: e.target.value })}
                className={inputCls}
                required
              />
            </div>
            <div>
              <label className={labelCls}>Status</label>
              <input
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Akreditasi</label>
              <input
                value={form.accreditation}
                onChange={(e) => setForm({ ...form, accreditation: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Kurikulum</label>
              <input
                value={form.curriculum}
                onChange={(e) => setForm({ ...form, curriculum: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-[#0B1F3A] dark:text-[#DFB54D]">
                Data Murid &amp; Pendidik
              </h4>
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    totalStudents: (Number(form.maleStudents) || 0) + (Number(form.femaleStudents) || 0),
                  })
                }
                className="text-[11px] font-semibold text-[#0B1F3A] dark:text-[#DFB54D] hover:underline cursor-pointer"
              >
                Hitung Total = L + P
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <div>
                <label className={labelCls}>Total Murid</label>
                <input
                  type="number"
                  min={0}
                  value={form.totalStudents}
                  onChange={(e) => setForm({ ...form, totalStudents: Number(e.target.value) })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Murid Laki-laki</label>
                <input
                  type="number"
                  min={0}
                  value={form.maleStudents}
                  onChange={(e) => setForm({ ...form, maleStudents: Number(e.target.value) })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Murid Perempuan</label>
                <input
                  type="number"
                  min={0}
                  value={form.femaleStudents}
                  onChange={(e) => setForm({ ...form, femaleStudents: Number(e.target.value) })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Guru</label>
                <input
                  type="number"
                  min={0}
                  value={form.teachers}
                  onChange={(e) => setForm({ ...form, teachers: Number(e.target.value) })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Tendik</label>
                <input
                  type="number"
                  min={0}
                  value={form.staff}
                  onChange={(e) => setForm({ ...form, staff: Number(e.target.value) })}
                  className={inputCls}
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className={labelCls}>Murid Kelas VII</label>
                <input
                  type="number"
                  min={0}
                  value={form.grade7Students ?? 0}
                  onChange={(e) => setForm({ ...form, grade7Students: Number(e.target.value) })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Murid Kelas VIII</label>
                <input
                  type="number"
                  min={0}
                  value={form.grade8Students ?? 0}
                  onChange={(e) => setForm({ ...form, grade8Students: Number(e.target.value) })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Murid Kelas IX</label>
                <input
                  type="number"
                  min={0}
                  value={form.grade9Students ?? 0}
                  onChange={(e) => setForm({ ...form, grade9Students: Number(e.target.value) })}
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <h4 className="text-xs font-bold text-[#0B1F3A] dark:text-[#DFB54D]">
              Sarana, Prasarana &amp; Utilitas
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className={labelCls}>Rombel</label>
                <input
                  type="number"
                  min={0}
                  value={form.rombel}
                  onChange={(e) => setForm({ ...form, rombel: Number(e.target.value) })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Ruang Kelas</label>
                <input
                  type="number"
                  min={0}
                  value={form.classrooms}
                  onChange={(e) => setForm({ ...form, classrooms: Number(e.target.value) })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Laboratorium</label>
                <input
                  type="number"
                  min={0}
                  value={form.labs}
                  onChange={(e) => setForm({ ...form, labs: Number(e.target.value) })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Perpustakaan</label>
                <input
                  type="number"
                  min={0}
                  value={form.libraries}
                  onChange={(e) => setForm({ ...form, libraries: Number(e.target.value) })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Luas Tanah (m²)</label>
                <input
                  type="number"
                  min={0}
                  value={form.landAreaSqm ?? 0}
                  onChange={(e) => setForm({ ...form, landAreaSqm: Number(e.target.value) })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Daya Listrik (VA)</label>
                <input
                  type="number"
                  min={0}
                  value={form.electricPowerVa ?? 0}
                  onChange={(e) => setForm({ ...form, electricPowerVa: Number(e.target.value) })}
                  className={inputCls}
                />
              </div>
              <div className="col-span-2">
                <label className={labelCls}>Akses Internet</label>
                <input
                  value={form.internetType ?? ''}
                  onChange={(e) => setForm({ ...form, internetType: e.target.value })}
                  placeholder="Dedicated / Fiber"
                  className={inputCls}
                />
              </div>
            </div>
            <div>
              <label className={labelCls}>Catatan Tambahan (Opsional)</label>
              <textarea
                rows={2}
                value={form.notes ?? ''}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Misal: Sumber pembaruan semester genap berdasarkan Dapodik..."
                className={inputCls}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setEditOpen(false)} className={btnSecondaryCls}>
              Batal
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Simpan Perubahan
            </button>
          </div>
        </form>
      </Modal>

      {/* Studio Kop Surat, TTD Ganda & Stempel */}
      <PdfStudioModal
        open={pdfStudioOpen}
        onClose={() => setPdfStudioOpen(false)}
        title={`Profil & Statistik ${stats.schoolName}`}
        subtitle={`NPSN ${stats.npsn} · Akreditasi ${stats.accreditation} · ${stats.curriculum}`}
        bodyText={statsSummaryBody}
        settings={pdfSettings}
        onChangeSettings={setPdfSettings}
        onNotify={(msg, type) => showToast(msg, type)}
        fileName={`statistik-smpn-97-jakarta-${stats.npsn}`}
      />
    </div>
  );
}
