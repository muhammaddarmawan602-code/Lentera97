import React, { useEffect, useState } from 'react';
import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';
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
  ArrowRight,
  BookOpen,
  Calendar,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Layers,
  Loader2,
  MapPin,
  Search,
  Target,
  Wifi,
  Youtube,
  Zap,
} from 'lucide-react';
import { db } from '../lib/firebase';
import {
  DOWNLOAD_CATEGORY_LABELS,
  DOWNLOAD_SOURCE_LABELS,
  HERO_CAMPUS_URL,
  LENTERA_LOGO_URL,
  LITERASI_LAB_URL,
  PUB_CATEGORY_LABELS,
  SAINS_DIGITAL_URL,
  SCHOOL_LOGO_URL,
  formatFileSize,
  formatTanggalID,
} from '../lib/format';
import { PublicDownload, PublicPublication, SchoolStats } from '../types/academic';
import { generateProfessionalPdf, loadSavedPdfSettings } from '../lib/pdfGenerator';
import {
  DEFAULT_SCHOOL_STATS,
  exportSchoolStatsPdf,
  KEMENDIKDASMEN_PROFILE_URL,
  normalizeSchoolStats,
  SCHOOL_STATS_DOC_ID,
} from '../lib/schoolStatsData';
import { Modal } from '../components/ui/Primitives';

type PublicRoute = 'home' | 'akademik' | 'program' | 'berita' | 'unduhan';

export function PublicPortal({
  route,
  onNavigate,
  onOpenLogin,
}: {
  route: PublicRoute;
  onNavigate: (r: PublicRoute) => void;
  onOpenLogin: () => void;
}) {
  const [publications, setPublications] = useState<PublicPublication[]>([]);
  const [downloads, setDownloads] = useState<PublicDownload[]>([]);
  const [schoolStats, setSchoolStats] = useState<SchoolStats>(DEFAULT_SCHOOL_STATS);
  const [downloadingStatsPdf, setDownloadingStatsPdf] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('semua');
  const [downloadCategory, setDownloadCategory] = useState<string>('semua');
  const [downloadSearch, setDownloadSearch] = useState('');
  const [activeArticle, setActiveArticle] = useState<PublicPublication | null>(null);
  const [activeDownload, setActiveDownload] = useState<PublicDownload | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function fetchPublished() {
      setLoading(true);
      try {
        const [pSnap, dSnap, sSnap] = await Promise.all([
          getDocs(
            query(
              collection(db, 'public_publications'),
              where('status', '==', 'diterbitkan'),
              limit(30)
            )
          ),
          getDocs(
            query(
              collection(db, 'public_downloads'),
              where('status', '==', 'diterbitkan'),
              limit(60)
            )
          ),
          getDoc(doc(db, 'school_stats', SCHOOL_STATS_DOC_ID)),
        ]);
        if (!cancelled) {
          const rows = pSnap.docs.map((d) => ({ id: d.id, ...d.data() } as PublicPublication));
          rows.sort((a, b) => (b.publishedAt?.toMillis?.() ?? 0) - (a.publishedAt?.toMillis?.() ?? 0));
          setPublications(rows);

          const dlRows = dSnap.docs.map((d) => ({ id: d.id, ...d.data() } as PublicDownload));
          dlRows.sort((a, b) => (b.publishedAt?.toMillis?.() ?? 0) - (a.publishedAt?.toMillis?.() ?? 0));
          setDownloads(dlRows);

          if (sSnap.exists()) {
            setSchoolStats(normalizeSchoolStats({ id: sSnap.id, ...(sSnap.data() as Partial<SchoolStats>) }));
          }
        }
      } catch {
        if (!cancelled) {
          setPublications([]);
          setDownloads([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchPublished();
    return () => {
      cancelled = true;
    };
  }, []);

  const navItems: { id: PublicRoute; label: string }[] = [
    { id: 'home', label: 'Beranda' },
    { id: 'akademik', label: 'Akademik' },
    { id: 'program', label: 'Program' },
    { id: 'berita', label: 'Berita' },
    { id: 'unduhan', label: 'Unduhan' },
  ];

  const featuredPrograms = publications.filter((p) =>
    ['program_unggulan', 'inovasi', 'capaian', 'prestasi'].includes(p.category)
  );
  const newsItems = publications.filter((p) =>
    ['berita', 'dokumentasi', 'profil'].includes(p.category)
  );

  const filteredAll =
    selectedCategory === 'semua'
      ? publications
      : publications.filter((p) => p.category === selectedCategory);

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8FB] dark:bg-[#081221] text-[#0F172A] dark:text-[#F1F5F9]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-[#0B1F3A]/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1200px] mx-auto h-full px-6 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="text-lg font-bold tracking-tight text-[#0B1F3A] dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Lentera Akademik 97
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  route === item.id
                    ? 'border-[#C99A2E] text-[#0B1F3A] dark:text-white font-semibold'
                    : 'border-transparent hover:text-[#0B1F3A] dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={onOpenLogin}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0B1F3A] hover:bg-[#132B4F] dark:bg-[#C99A2E] dark:hover:bg-[#B0821C] text-white dark:text-[#061224] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Masuk Ruang Kerja
          </button>
        </div>
      </header>

      {/* Mobile compact nav */}
      <div className="md:hidden bg-white dark:bg-[#0B1F3A] border-b border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center gap-4 overflow-x-auto">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            className={`text-xs font-medium whitespace-nowrap shrink-0 py-1 border-b-2 ${
              route === item.id
                ? 'border-[#C99A2E] text-[#0B1F3A] dark:text-white font-semibold'
                : 'border-transparent text-slate-600 dark:text-slate-300'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <main className="flex-1">
        {route === 'home' && (
          <>
            {/* Editorial Split Hero */}
            <section className="relative bg-[#0B1F3A] text-white overflow-hidden">
              <div className="absolute inset-0">
                <img
                  src={HERO_CAMPUS_URL}
                  alt="Halaman gedung belajar SMP Negeri 97 Jakarta pada pagi hari"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover opacity-35"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#061224]/95 via-[#0B1F3A]/85 to-[#0B1F3A]/55" />
              </div>
              <div className="relative max-w-[1200px] mx-auto px-6 py-20 lg:py-28 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                <div className="lg:col-span-8">
                  <div className="flex items-center gap-3 mb-6">
                    <img
                      src={SCHOOL_LOGO_URL}
                      alt="Logo resmi SMP Negeri 97 Jakarta"
                      className="w-12 h-12 object-contain"
                    />
                    <div className="text-xs text-slate-200 leading-snug">
                      <div className="font-semibold text-white tracking-wide">
                        SMP Negeri 97 Jakarta
                      </div>
                      <div className="text-[#DFB54D]">
                        Pusat Kendali dan Pengelolaan Akademik
                      </div>
                    </div>
                  </div>
                  <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.15] text-balance">
                    Satu Ruang Kerja, Seluruh Pengelolaan Akademik.
                  </h1>
                  <p className="mt-5 text-base sm:text-lg text-slate-200 max-w-2xl leading-relaxed">
                    Ruang kolaborasi akademik resmi SMP Negeri 97 Jakarta untuk menyelaraskan
                    perencanaan, kurikulum, asesmen, pendampingan guru, serta publikasi capaian
                    murid lintas tahun pelajaran.
                  </p>
                  <div className="mt-8 flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      onClick={onOpenLogin}
                      className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-lg bg-[#C99A2E] hover:bg-[#B0821C] text-[#061224] transition-colors cursor-pointer"
                    >
                      Buka Ruang Kerja Internal
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('program')}
                      className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium rounded-lg border border-white/30 hover:bg-white/10 text-white transition-colors cursor-pointer"
                    >
                      Lihat Program Unggulan
                    </button>
                  </div>
                </div>
                <div className="hidden lg:flex lg:col-span-4 justify-end">
                  <div className="bg-white/95 rounded-2xl p-8 border border-white/20 max-w-xs text-center shadow-xl">
                    <img
                      src={LENTERA_LOGO_URL}
                      alt="Emblem Lentera Akademik 97"
                      className="w-28 h-28 mx-auto object-contain"
                    />
                    <p className="mt-4 text-sm font-bold text-[#0B1F3A]">Lentera Akademik 97</p>
                    <p className="mt-1 text-xs text-slate-600">
                      Portal informasi publik terverifikasi dan ruang kendali tim akademik.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* 5 Core Academic Pillars */}
            <section className="max-w-[1200px] mx-auto px-6 py-16 lg:py-20">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold text-[#8F6814] dark:text-[#DFB54D] tracking-wide">
                  Siklus Pengelolaan Akademik
                </p>
                <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-[#0B1F3A] dark:text-white text-balance">
                  Lima proses terhubung untuk mutu pembelajaran berkelanjutan.
                </h2>
              </div>

              <div className="mt-10 grid grid-cols-1 md:grid-cols-5 gap-6 border-t border-slate-200 dark:border-slate-800 pt-8">
                {[
                  { no: '01', title: 'Merencanakan', desc: 'Menyusun rencana, program kerja, target, indikator, dan kalender pendidikan.' },
                  { no: '02', title: 'Mengelola', desc: 'Mengatur pelaksanaan kegiatan, pembagian tugas, kurikulum, dan arsip digital.' },
                  { no: '03', title: 'Memantau', desc: 'Mengawal progres program, tenggat tugas, serta pendampingan guru secara terukur.' },
                  { no: '04', title: 'Mengevaluasi', desc: 'Menganalisis hasil asesmen dan temuan lapangan berbasis data yang sah.' },
                  { no: '05', title: 'Meningkatkan', desc: 'Menetapkan rencana tindak lanjut lintas semester dan tahun pelajaran.' },
                ].map((step) => (
                  <div key={step.no} className="space-y-2">
                    <div className="font-mono text-xs font-semibold text-[#C99A2E] tabular-nums">
                      {step.no}.
                    </div>
                    <h3 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                      {step.title}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {step.desc}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Editorial Visual Highlights */}
            <section className="bg-white dark:bg-[#0E1E36] border-y border-slate-200 dark:border-slate-800 py-16">
              <div className="max-w-[1200px] mx-auto px-6 grid grid-cols-1 md:grid-cols-2 gap-10 items-stretch">
                <article className="flex flex-col">
                  <div className="aspect-[4/3] w-full overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
                    <img
                      src={LITERASI_LAB_URL}
                      alt="Murid belajar bersama di perpustakaan modern SMP Negeri 97 Jakarta"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="mt-5">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Budaya Akademik · Perpustakaan & Literasi
                    </div>
                    <h3 className="mt-1.5 text-xl font-bold text-[#0B1F3A] dark:text-white">
                      Penguatan Literasi dan Numerasi Terarah
                    </h3>
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      Kurikulum dan kegiatan membaca terjadwal mendukung murid mengembangkan nalar
                      kritis, pemahaman bacaan, serta kecakapan riset sejak dini.
                    </p>
                  </div>
                </article>

                <article className="flex flex-col">
                  <div className="aspect-[4/3] w-full overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
                    <img
                      src={SAINS_DIGITAL_URL}
                      alt="Ruang pembelajaran sains dan digital SMP Negeri 97 Jakarta"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="mt-5">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Inovasi Pembelajaran · Laboratorium & Teknologi
                    </div>
                    <h3 className="mt-1.5 text-xl font-bold text-[#0B1F3A] dark:text-white">
                      Pembelajaran Sains dan Asesmen Berbasis Bukti
                    </h3>
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      Eksperimen laboratorium dipadukan dengan pemetaan capaian murid yang terukur
                      untuk memastikan setiap rencana tindak lanjut pembelajaran tepat sasaran.
                    </p>
                  </div>
                </article>
              </div>
            </section>

            {/* Published Public Content Section */}
            <section className="max-w-[1200px] mx-auto px-6 py-16 lg:py-20">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <p className="text-xs font-semibold text-[#8F6814] dark:text-[#DFB54D]">
                    Publikasi Resmi
                  </p>
                  <h2 className="mt-1 text-2xl font-bold text-[#0B1F3A] dark:text-white">
                    Program, Capaian, dan Berita Akademik Terbaru
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('berita')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B1F3A] dark:text-[#DFB54D] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Lihat semua publikasi
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {loading ? (
                <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-44 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
                  ))}
                </div>
              ) : publications.length === 0 ? (
                <div className="mt-8 py-12 px-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1E36]">
                  <Globe className="w-8 h-8 text-slate-400 mx-auto mb-3" />
                  <h3 className="text-base font-semibold text-[#0B1F3A] dark:text-white">
                    Belum ada publikasi yang diterbitkan
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    Seluruh konten area publik hanya ditampilkan setelah disetujui dan diterbitkan
                    secara resmi oleh tim akademik melalui ruang kerja internal.
                  </p>
                </div>
              ) : (
                <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
                  {publications.slice(0, 6).map((pub) => (
                    <article
                      key={pub.id}
                      onClick={() => setActiveArticle(pub)}
                      className="group flex flex-col bg-white dark:bg-[#0E1E36] rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden cursor-pointer hover:border-[#C99A2E] transition-colors"
                    >
                      {pub.coverImageUrl && (
                        <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                          <img
                            src={pub.coverImageUrl}
                            alt={pub.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                          />
                        </div>
                      )}
                      <div className="p-5 flex-1 flex flex-col">
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {PUB_CATEGORY_LABELS[pub.category] || pub.category} ·{' '}
                          {formatTanggalID(pub.publishedAt)}
                        </div>
                        <h3 className="mt-2 text-base font-bold text-[#0B1F3A] dark:text-white group-hover:text-[#8F6814] dark:group-hover:text-[#DFB54D] transition-colors line-clamp-2">
                          {pub.title}
                        </h3>
                        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 line-clamp-3 flex-1">
                          {pub.excerpt}
                        </p>
                        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs font-semibold text-[#0B1F3A] dark:text-[#DFB54D]">
                          Baca selengkapnya
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {route === 'akademik' && (() => {
          const genderChart = [
            { name: 'Laki-laki', value: schoolStats.maleStudents, color: '#0B1F3A' },
            { name: 'Perempuan', value: schoolStats.femaleStudents, color: '#C99A2E' },
          ];
          const facilityChart = [
            { name: 'R. Kelas', jumlah: schoolStats.classrooms, fill: '#0B1F3A' },
            { name: 'Rombel', jumlah: schoolStats.rombel, fill: '#1E40AF' },
            { name: 'Lab', jumlah: schoolStats.labs, fill: '#C99A2E' },
            { name: 'Perpus', jumlah: schoolStats.libraries, fill: '#0F766E' },
          ];
          const totalGender = Math.max(1, schoolStats.maleStudents + schoolStats.femaleStudents);
          const malePct = Math.round((schoolStats.maleStudents / totalGender) * 100);
          const ratioGuru =
            schoolStats.teachers > 0 ? (schoolStats.totalStudents / schoolStats.teachers).toFixed(1) : '-';
          const ratioRombel =
            schoolStats.rombel > 0 ? (schoolStats.totalStudents / schoolStats.rombel).toFixed(1) : '-';

          return (
            <section className="max-w-[1200px] mx-auto px-6 py-14 space-y-14">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                <div className="max-w-3xl">
                  <p className="text-xs font-semibold text-[#8F6814] dark:text-[#DFB54D]">
                    Profil &amp; Data Statistik Akademik
                  </p>
                  <h1 className="mt-2 text-3xl sm:text-4xl font-bold text-[#0B1F3A] dark:text-white text-balance">
                    Tata Kelola &amp; Statistik {schoolStats.schoolName}
                  </h1>
                  <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed flex items-start gap-2">
                    <MapPin className="w-4 h-4 shrink-0 mt-1 text-[#C99A2E]" />
                    <span>
                      NPSN {schoolStats.npsn} · Akreditasi {schoolStats.accreditation} · {schoolStats.curriculum} —{' '}
                      {[schoolStats.address, schoolStats.district, schoolStats.city, schoolStats.postalCode]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <a
                    href={schoolStats.sourceUrl || KEMENDIKDASMEN_PROFILE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1E36] text-[#0B1F3A] dark:text-slate-200 hover:border-[#C99A2E]"
                  >
                    <Globe className="w-4 h-4" />
                    Data Kemendikdasmen
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    disabled={downloadingStatsPdf}
                    onClick={async () => {
                      setDownloadingStatsPdf(true);
                      try {
                        await exportSchoolStatsPdf(schoolStats);
                      } finally {
                        setDownloadingStatsPdf(false);
                      }
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#C99A2E] hover:bg-[#B0821C] text-[#061224] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {downloadingStatsPdf ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                    Unduh PDF Statistik
                  </button>
                </div>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    label: 'Total Murid Aktif',
                    value: schoolStats.totalStudents.toLocaleString('id-ID'),
                    sub: `${schoolStats.maleStudents} L · ${schoolStats.femaleStudents} P`,
                  },
                  {
                    label: 'Pendidik (Guru)',
                    value: `${schoolStats.teachers}`,
                    sub: schoolStats.staff > 0 ? `+ ${schoolStats.staff} tendik` : `Rasio ${ratioGuru}:1`,
                  },
                  {
                    label: 'Rombongan Belajar',
                    value: `${schoolStats.rombel}`,
                    sub: `Rata-rata ${ratioRombel} murid/rombel`,
                  },
                  {
                    label: 'Ruang & Sarpras',
                    value: `${schoolStats.classrooms} Kelas`,
                    sub: `${schoolStats.labs} lab · ${schoolStats.libraries} perpustakaan`,
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] p-5"
                  >
                    <div className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</div>
                    <div className="mt-1.5 text-2xl sm:text-3xl font-bold text-[#0B1F3A] dark:text-white tabular-nums">
                      {stat.value}
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{stat.sub}</div>
                  </div>
                ))}
              </div>

              {/* Interactive Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] p-6">
                  <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                    Komposisi Murid (Laki-laki &amp; Perempuan)
                  </h2>
                  <div className="h-[230px] mt-3">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={genderChart}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={56}
                          outerRadius={86}
                          paddingAngle={2}
                        >
                          {genderChart.map((entry) => (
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
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-sm bg-[#0B1F3A]" />
                      <span>
                        Laki-laki: <strong>{schoolStats.maleStudents}</strong> ({malePct}%)
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-sm bg-[#C99A2E]" />
                      <span>
                        Perempuan: <strong>{schoolStats.femaleStudents}</strong> ({100 - malePct}%)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] p-6">
                  <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                    Diagram Sarana &amp; Prasarana Utama
                  </h2>
                  <div className="h-[260px] mt-3">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={facilityChart} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                        <Tooltip
                          formatter={(value) => [`${value}`, 'Jumlah']}
                          contentStyle={{ borderRadius: 8, fontSize: 12 }}
                        />
                        <Bar dataKey="jumlah" radius={[6, 6, 0, 0]} maxBarSize={62}>
                          {facilityChart.map((entry) => (
                            <Cell key={entry.name} fill={entry.fill} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Infrastructure Photo Highlights */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] overflow-hidden">
                  <div className="aspect-[16/10] bg-slate-100 dark:bg-slate-800">
                    <img
                      src={HERO_CAMPUS_URL}
                      alt="Kampus SMP Negeri 97 Jakarta"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4">
                    <div className="text-xs font-semibold text-[#8F6814] dark:text-[#DFB54D]">
                      Luas Lahan
                    </div>
                    <div className="text-lg font-bold text-[#0B1F3A] dark:text-white mt-0.5 tabular-nums">
                      {schoolStats.landAreaSqm ? `${schoolStats.landAreaSqm.toLocaleString('id-ID')} m²` : '-'}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">{schoolStats.scheduleType || 'Sehari Penuh / 5 hari'}</div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] overflow-hidden">
                  <div className="aspect-[16/10] bg-slate-100 dark:bg-slate-800">
                    <img
                      src={LITERASI_LAB_URL}
                      alt="Perpustakaan SMP Negeri 97 Jakarta"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4">
                    <div className="text-xs font-semibold text-[#8F6814] dark:text-[#DFB54D]">
                      Pusat Literasi
                    </div>
                    <div className="text-lg font-bold text-[#0B1F3A] dark:text-white mt-0.5 tabular-nums">
                      {schoolStats.libraries} Perpustakaan
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">Mendukung budaya baca dan riset murid</div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] overflow-hidden">
                  <div className="aspect-[16/10] bg-slate-100 dark:bg-slate-800">
                    <img
                      src={SAINS_DIGITAL_URL}
                      alt="Laboratorium dan jaringan internet SMP Negeri 97 Jakarta"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4">
                    <div className="text-xs font-semibold text-[#8F6814] dark:text-[#DFB54D]">
                      Laboratorium &amp; Utilitas
                    </div>
                    <div className="text-lg font-bold text-[#0B1F3A] dark:text-white mt-0.5 tabular-nums">
                      {schoolStats.labs} Laboratorium
                    </div>
                    <div className="text-xs text-slate-500 mt-1 flex flex-wrap gap-3">
                      <span className="inline-flex items-center gap-1">
                        <Zap className="w-3.5 h-3.5 text-[#C99A2E]" />
                        {schoolStats.electricPowerVa ? `${schoolStats.electricPowerVa.toLocaleString('id-ID')} VA` : '-'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Wifi className="w-3.5 h-3.5 text-[#C99A2E]" />
                        {schoolStats.internetType || '-'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 4 Pillars */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 pt-2">
                {[
                  { icon: Layers, title: 'Kurikulum Terstruktur', desc: 'Pengelolaan Kurikulum Satuan Pendidikan, struktur jam pelajaran, CP, ATP, dan perangkat ajar lintas tahun.' },
                  { icon: Target, title: 'Asesmen Berbasis Bukti', desc: 'Pemetaan hasil formatif, sumatif, ASAS, dan TKA secara objektif untuk perbaikan mutu belajar murid.' },
                  { icon: BookOpen, title: 'Pendampingan Guru', desc: 'Supervisi akademik, telaah perangkat, serta penguatan komunitas belajar pendidik yang konstruktif.' },
                  { icon: FileText, title: 'Publikasi Terkurasi', desc: 'Pemisahan ketat antara arsip internal sekolah dan informasi akademik yang dibuka untuk publik.' },
                ].map((card) => {
                  const Icon = card.icon;
                  return (
                    <div
                      key={card.title}
                      className="bg-white dark:bg-[#0E1E36] border border-slate-200 dark:border-slate-800 rounded-xl p-6"
                    >
                      <Icon className="w-5 h-5 text-[#C99A2E]" />
                      <h2 className="mt-4 text-base font-bold text-[#0B1F3A] dark:text-white">
                        {card.title}
                      </h2>
                      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {card.desc}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })()}

        {(route === 'program' || route === 'berita') && (
          <section className="max-w-[1200px] mx-auto px-6 py-14">
            <div className="pb-6 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#8F6814] dark:text-[#DFB54D]">
                  {route === 'program' ? 'Program & Capaian' : 'Berita & Dokumentasi'}
                </p>
                <h1 className="mt-1 text-3xl font-bold text-[#0B1F3A] dark:text-white">
                  {route === 'program'
                    ? 'Program Unggulan dan Inovasi'
                    : 'Berita Akademik SMP Negeri 97 Jakarta'}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
                {[
                  { id: 'semua', label: 'Semua' },
                  { id: 'program_unggulan', label: 'Program Unggulan' },
                  { id: 'inovasi', label: 'Inovasi' },
                  { id: 'prestasi', label: 'Prestasi Murid' },
                  { id: 'berita', label: 'Berita' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSelectedCategory(tab.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                      selectedCategory === tab.id
                        ? 'bg-white dark:bg-[#0B1F3A] text-[#0B1F3A] dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-[#0B1F3A]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {(() => {
              const sourceList =
                selectedCategory !== 'semua'
                  ? filteredAll
                  : route === 'program'
                  ? featuredPrograms.length > 0
                    ? featuredPrograms
                    : publications
                  : newsItems.length > 0
                  ? newsItems
                  : publications;

              if (loading) {
                return (
                  <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="h-44 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
                    ))}
                  </div>
                );
              }
              if (sourceList.length === 0) {
                return (
                  <div className="mt-8 py-14 px-6 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1E36]">
                    <Calendar className="w-8 h-8 text-slate-400 mx-auto mb-3" />
                    <h3 className="text-base font-semibold text-[#0B1F3A] dark:text-white">
                      Belum ada konten yang diterbitkan pada kategori ini
                    </h3>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                      Tim akademik akan menampilkan publikasi resmi setelah proses peninjauan dan persetujuan selesai.
                    </p>
                  </div>
                );
              }
              return (
                <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
                  {sourceList.map((pub) => (
                    <article
                      key={pub.id}
                      onClick={() => setActiveArticle(pub)}
                      className="group flex flex-col bg-white dark:bg-[#0E1E36] rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden cursor-pointer hover:border-[#C99A2E] transition-colors"
                    >
                      {pub.coverImageUrl && (
                        <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                          <img
                            src={pub.coverImageUrl}
                            alt={pub.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <div className="p-5 flex-1 flex flex-col">
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {PUB_CATEGORY_LABELS[pub.category] || pub.category} ·{' '}
                          {formatTanggalID(pub.publishedAt)}
                        </div>
                        <h3 className="mt-2 text-base font-bold text-[#0B1F3A] dark:text-white line-clamp-2">
                          {pub.title}
                        </h3>
                        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 line-clamp-3 flex-1">
                          {pub.excerpt}
                        </p>
                      </div>
                    </article>
                  ))}
                </div>
              );
            })()}
          </section>
        )}

        {route === 'unduhan' && (
          <section className="max-w-[1200px] mx-auto px-6 py-14 space-y-8">
            <div className="max-w-2xl">
              <h1 className="text-3xl font-bold text-[#0B1F3A] dark:text-white">
                Pusat Unduhan Akademik
              </h1>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Kumpulan kalender program, surat edaran, panduan, formulir, serta media pembelajaran resmi yang telah diterbitkan SMP Negeri 97 Jakarta untuk murid dan orang tua/wali.
              </p>
            </div>

            <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={downloadSearch}
                  onChange={(e) => setDownloadSearch(e.target.value)}
                  placeholder="Cari surat edaran, kalender program, panduan..."
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1E36] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#C99A2E]/40"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[['semua', 'Semua'], ...Object.entries(DOWNLOAD_CATEGORY_LABELS)].map(([k, v]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setDownloadCategory(k)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                      downloadCategory === k
                        ? 'bg-[#0B1F3A] text-white dark:bg-[#C99A2E] dark:text-[#061224]'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            {(() => {
              const filteredDl = downloads.filter((d) => {
                if (downloadCategory !== 'semua' && d.category !== downloadCategory) return false;
                if (downloadSearch.trim()) {
                  const needle = downloadSearch.toLowerCase();
                  return `${d.title} ${d.description || ''} ${d.fileName || ''}`.toLowerCase().includes(needle);
                }
                return true;
              });
              if (loading) {
                return <p className="text-sm text-slate-500">Memuat daftar unduhan...</p>;
              }
              if (filteredDl.length === 0) {
                return (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1E36] py-12 px-6 text-center">
                    <Download className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                    <p className="text-sm font-semibold text-[#0B1F3A] dark:text-white">
                      Belum ada berkas yang tersedia pada filter ini
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Dokumen resmi akan ditampilkan di sini segera setelah diterbitkan oleh tim akademik.
                    </p>
                  </div>
                );
              }
              return (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {filteredDl.map((dl) => (
                    <article
                      key={dl.id}
                      className="flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] p-5"
                    >
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {DOWNLOAD_CATEGORY_LABELS[dl.category] || dl.category} ·{' '}
                        {formatTanggalID(dl.publishedAt)}
                      </div>
                      <h3 className="mt-2 text-base font-bold text-[#0B1F3A] dark:text-white line-clamp-2">
                        {dl.title}
                      </h3>
                      {dl.description && (
                        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 line-clamp-3 flex-1">
                          {dl.description}
                        </p>
                      )}
                      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-400 truncate">
                          {DOWNLOAD_SOURCE_LABELS[dl.sourceType] || dl.sourceType}
                          {dl.sizeBytes ? ` · ${formatFileSize(dl.sizeBytes)}` : ''}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {dl.sourceType === 'upload' && dl.fileDataUrl && (
                            <a
                              href={dl.fileDataUrl}
                              download={dl.fileName || 'dokumen-smpn97'}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0B1F3A] hover:bg-[#132B4F] text-white"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Unduh
                            </a>
                          )}
                          {dl.sourceType === 'ai_doc' && (
                            <>
                              <button
                                type="button"
                                onClick={() => setActiveDownload(dl)}
                                className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                              >
                                Baca
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  generateProfessionalPdf({
                                    title: dl.title,
                                    subtitle: `${DOWNLOAD_CATEGORY_LABELS[dl.category]} · ${dl.academicYearLabel ? `TP ${dl.academicYearLabel}` : 'SMP Negeri 97 Jakarta'}`,
                                    bodyText: dl.content || '',
                                    settings: loadSavedPdfSettings(dl.academicYearLabel || '2026/2027'),
                                  })
                                }
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#C99A2E] hover:bg-[#B0821C] text-[#061224] cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                PDF
                              </button>
                            </>
                          )}
                          {dl.sourceType === 'youtube' && (
                            <button
                              type="button"
                              onClick={() => setActiveDownload(dl)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0B1F3A] text-white cursor-pointer"
                            >
                              <Youtube className="w-3.5 h-3.5" />
                              Tonton
                            </button>
                          )}
                          {(dl.sourceType === 'gdrive' || dl.sourceType === 'url') && dl.url && (
                            <a
                              href={dl.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0B1F3A] text-white"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Buka
                            </a>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              );
            })()}
          </section>
        )}
      </main>

      {/* Clean Minimal Footer */}
      <footer className="bg-[#0B1F3A] text-slate-300 border-t border-slate-800">
        <div className="max-w-[1200px] mx-auto px-6 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <img
              src={SCHOOL_LOGO_URL}
              alt="Logo SMP Negeri 97 Jakarta"
              className="w-10 h-10 object-contain"
            />
            <div>
              <div className="text-sm font-bold text-white">Lentera Akademik 97</div>
              <div className="text-xs text-slate-400">
                SMP Negeri 97 Jakarta · Wakil Kepala Sekolah Bidang Akademik
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-slate-300">
            <button type="button" onClick={() => onNavigate('akademik')} className="hover:text-white cursor-pointer">
              Profil Akademik
            </button>
            <button type="button" onClick={() => onNavigate('program')} className="hover:text-white cursor-pointer">
              Program Unggulan
            </button>
            <button type="button" onClick={() => onNavigate('berita')} className="hover:text-white cursor-pointer">
              Berita
            </button>
            <button type="button" onClick={() => onNavigate('unduhan')} className="hover:text-white cursor-pointer">
              Pusat Unduhan
            </button>
            <button type="button" onClick={onOpenLogin} className="text-[#DFB54D] hover:underline font-semibold cursor-pointer">
              Akses Internal
            </button>
          </div>
        </div>
      </footer>

      {/* Article Reader Modal */}
      <Modal
        open={Boolean(activeArticle)}
        onClose={() => setActiveArticle(null)}
        title={activeArticle?.title || ''}
        subtitle={
          activeArticle
            ? `${PUB_CATEGORY_LABELS[activeArticle.category] || activeArticle.category} · ${formatTanggalID(activeArticle.publishedAt)}${
                activeArticle.academicYearLabel ? ` · TP ${activeArticle.academicYearLabel}` : ''
              }`
            : ''
        }
        size="xl"
      >
        {activeArticle && (
          <div className="space-y-5">
            {activeArticle.coverImageUrl && (
              <div className="aspect-[16/9] w-full overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800">
                <img
                  src={activeArticle.coverImageUrl}
                  alt={activeArticle.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            )}
            <p className="text-base font-medium text-slate-700 dark:text-slate-200 leading-relaxed">
              {activeArticle.excerpt}
            </p>
            <div className="border-t border-slate-200 dark:border-slate-800 pt-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
              {activeArticle.content}
            </div>
            {activeArticle.authorUnit && (
              <p className="text-xs text-slate-500 pt-2">
                Diterbitkan oleh: {activeArticle.authorUnit}
              </p>
            )}
          </div>
        )}
      </Modal>

      {/* Public Download Preview / YouTube Modal */}
      <Modal
        open={Boolean(activeDownload)}
        onClose={() => setActiveDownload(null)}
        title={activeDownload?.title || ''}
        subtitle={
          activeDownload
            ? `${DOWNLOAD_CATEGORY_LABELS[activeDownload.category] || activeDownload.category} · ${DOWNLOAD_SOURCE_LABELS[activeDownload.sourceType] || activeDownload.sourceType}`
            : ''
        }
        size="xl"
      >
        {activeDownload && (
          <div className="space-y-4">
            {activeDownload.sourceType === 'youtube' && activeDownload.externalId ? (
              <div className="aspect-video w-full rounded-lg overflow-hidden bg-black">
                <iframe
                  src={`https://www.youtube.com/embed/${activeDownload.externalId}`}
                  title={activeDownload.title}
                  className="w-full h-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            ) : (
              <div className="space-y-4">
                {activeDownload.description && (
                  <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                    {activeDownload.description}
                  </p>
                )}
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0B172A] text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed max-h-[52vh] overflow-y-auto">
                  {activeDownload.content}
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      generateProfessionalPdf({
                        title: activeDownload.title,
                        subtitle: `${DOWNLOAD_CATEGORY_LABELS[activeDownload.category]} · ${activeDownload.academicYearLabel ? `TP ${activeDownload.academicYearLabel}` : 'SMP Negeri 97 Jakarta'}`,
                        bodyText: activeDownload.content || '',
                        settings: loadSavedPdfSettings(activeDownload.academicYearLabel || '2026/2027'),
                      })
                    }
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-[#C99A2E] hover:bg-[#B0821C] text-[#061224] cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Unduh sebagai PDF
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
