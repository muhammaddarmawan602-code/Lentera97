import React from 'react';
import { BookOpen, CalendarRange, FileSpreadsheet, FileText, Lock, Sparkles, Users } from 'lucide-react';
import { PageHeader } from '../../components/ui/Primitives';

const GUIDE_SECTIONS = [
  {
    icon: CalendarRange,
    title: 'Tahun Pelajaran & Semester',
    body: 'Pilih Tahun Pelajaran dan Semester aktif pada bilah atas ruang kerja. Seluruh modul akan menampilkan data sesuai periode tersebut. Saat menambahkan tahun pelajaran baru, data lama tetap tersimpan rapi sebagai arsip dan nilai asesmen maupun catatan supervisi tidak disalin otomatis.',
  },
  {
    icon: Users,
    title: 'Peran & Hak Akses Tim',
    body: 'Akses ruang kerja bersifat khusus undangan. Pemilik Aplikasi dan Admin Akademik dapat mengelola tim, menyetujui dokumen, dan menerbitkan publikasi. Penyunting dapat menyusun dan memperbarui data akademiknya sendiri. Pembaca dapat melihat informasi non-sensitif yang diizinkan.',
  },
  {
    icon: BookOpen,
    title: 'Alur Pengelolaan Akademik',
    body: 'Gunakan Program Kerja untuk memetakan sasaran, indikator, anggaran, dan evaluasi. Hubungkan kegiatan pada Kalender Akademik serta tindak lanjut di Tugas. Pantau keterlaksanaan pembelajaran di Kurikulum, Asesmen, dan Pemantauan Guru.',
  },
  {
    icon: FileSpreadsheet,
    title: 'Impor Excel, Analisis Akademik & Rapor Pendidikan',
    body: 'Modul Analisis Akademik membaca spreadsheet umum (.xlsx/.csv) untuk statistik cepat dan grafik per kelas/mapel. Modul Rapor Pendidikan (PBD) khusus menganalisis file Rapor Pendidikan Kemendikdasmen (Excel atau Google Drive) menjadi dokumen resmi 7 bagian lengkap dengan Siklus IRB, RKJP, Rancangan ARKAS, lampiran skor mentah, pengesahan Ketua Komite & Kepala Sekolah, serta ekspor PDF siap cetak.',
  },
  {
    icon: FileText,
    title: 'Studio Laporan & PDF Resmi',
    body: 'Susun naskah laporan, ajukan untuk pemeriksaan pimpinan, lalu unduh dalam format PDF vektor (A4, A3, F4, Letter, atau Kustom) dengan pilihan orientasi, margin milimeter, kop surat SMP Negeri 97 Jakarta, dan penomoran halaman konsisten.',
  },
  {
    icon: Sparkles,
    title: 'Penggunaan Asisten AI Lentera',
    body: 'Gunakan Mode Cepat untuk perumusan singkat dan Mode Mendalam untuk analisis terstruktur. Setiap keluaran AI berstatus draf — periksa selalu kesesuaian fakta dan angka sebelum disahkan atau dipublikasikan.',
  },
  {
    icon: Lock,
    title: 'Pemisahan Data Publik & Internal',
    body: 'Hanya artikel di Publikasi Akademik dan berkas di Pusat Unduhan yang berstatus "Diterbitkan" yang tampil di halaman publik sekolah. Nilai asesmen murid, catatan pemantauan guru, jurnal pribadi, dan log aktivitas internal tidak pernah terbuka untuk umum.',
  },
  {
    icon: FileText,
    title: 'Perbedaan Fungsi Modul Dokumen (Anti Tumpang Tindih)',
    body: 'Pusat File & Media menyimpan materi kerja internal tim. Arsip Digital Cerdas menyimpan dokumen resmi jangka panjang (SK, notulen, bukti dukung). Studio Laporan menyusun dokumen ber-kop surat, tanda tangan ganda (Wakasek & Kepala Sekolah), stempel & PDF. Statistik Sekolah mengelola profil dan grafik sekolah untuk publik dan ekspor PDF. Publikasi Akademik menerbitkan berita/artikel ke halaman /berita. Pusat Unduhan membagikan file (unggahan, Google Drive, YouTube, atau dokumen PDF buatan AI) untuk diunduh masyarakat sekolah di /unduhan.',
  },
];

export function HelpView() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Panduan Pengguna"
        subtitle="Petunjuk ringkas penggunaan Lentera Akademik 97 untuk mendukung tata kelola akademik SMP Negeri 97 Jakarta."
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {GUIDE_SECTIONS.map((sec) => {
          const Icon = sec.icon;
          return (
            <div
              key={sec.title}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1E36] p-6"
            >
              <div className="flex items-center gap-3 mb-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#F3F6FA] dark:bg-slate-800 text-[#0B1F3A] dark:text-[#DFB54D] flex items-center justify-center shrink-0">
                  <Icon className="w-4.5 h-4.5" />
                </div>
                <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">{sec.title}</h2>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{sec.body}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
