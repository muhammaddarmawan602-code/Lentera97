export const SCHOOL_LOGO_URL = '/assets/aistudio/logo_97_8e71a650.png';
export const LENTERA_LOGO_URL = '/assets/aistudio/Ikon_Web_Lentera_Akademik_97_84c4b48a.png';
export const HERO_CAMPUS_URL = '/src/assets/images/hero_smp97_campus_1798071622881.jpg';
export const LITERASI_LAB_URL = '/src/assets/images/program_literasi_lab_1798071622069.jpg';
export const SAINS_DIGITAL_URL = '/src/assets/images/program_sains_digital_1798071622723.jpg';

const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function formatTanggalID(input?: string | Date | { toDate?: () => Date } | null): string {
  if (!input) return '-';
  let date: Date;
  if (typeof input === 'string') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(input)) {
      const [y, m, d] = input.split('-').map(Number);
      date = new Date(y, m - 1, d);
    } else {
      date = new Date(input);
    }
  } else if (input instanceof Date) {
    date = input;
  } else if (typeof input.toDate === 'function') {
    date = input.toDate();
  } else {
    return '-';
  }
  if (Number.isNaN(date.getTime())) return '-';
  return `${date.getDate()} ${INDONESIAN_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatRupiah(amount?: number | null): string {
  if (amount === undefined || amount === null || Number.isNaN(amount)) return 'Rp 0';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatAngka(num?: number | null, digits = 0): string {
  if (num === undefined || num === null || Number.isNaN(num)) return '0';
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(num);
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2).replace('.', ',')} MB`;
}

export function getGreetingByTime(): string {
  const hour = new Date().getHours();
  if (hour < 11) return 'Selamat pagi';
  if (hour < 15) return 'Selamat siang';
  if (hour < 18) return 'Selamat sore';
  return 'Selamat malam';
}

export function getTodayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function csvSafeCell(value: string | number | boolean | null | undefined): string {
  const raw = String(value ?? '');
  return /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
}

export const ROLE_LABELS: Record<string, string> = {
  owner: 'Pemilik Aplikasi',
  admin: 'Admin Akademik',
  editor: 'Penyunting',
  viewer: 'Pembaca',
};

export const PROGRAM_STATUS_LABELS: Record<string, string> = {
  belum_dimulai: 'Belum Dimulai',
  sedang_berjalan: 'Sedang Berjalan',
  menunggu: 'Menunggu',
  selesai: 'Selesai',
  ditunda: 'Ditunda',
  dibatalkan: 'Dibatalkan',
};

export const TASK_STATUS_LABELS: Record<string, string> = {
  belum: 'Belum Dikerjakan',
  dikerjakan: 'Sedang Dikerjakan',
  pemeriksaan: 'Menunggu Pemeriksaan',
  selesai: 'Selesai',
  terlambat: 'Terlambat',
};

export const TASK_PRIORITY_LABELS: Record<string, string> = {
  rendah: 'Rendah',
  sedang: 'Sedang',
  tinggi: 'Tinggi',
  mendesak: 'Mendesak',
};

export const REPORT_STATUS_LABELS: Record<string, string> = {
  draf: 'Draf',
  diajukan: 'Diajukan',
  pemeriksaan: 'Dalam Pemeriksaan',
  revisi: 'Perlu Revisi',
  disetujui: 'Disetujui',
  diterbitkan: 'Diterbitkan',
  diarsipkan: 'Diarsipkan',
};

export const PUB_CATEGORY_LABELS: Record<string, string> = {
  profil: 'Profil Akademik',
  program_unggulan: 'Program Unggulan',
  inovasi: 'Inovasi Pendidikan',
  dokumentasi: 'Dokumentasi Kegiatan',
  capaian: 'Capaian Akademik',
  prestasi: 'Karya dan Prestasi Murid',
  berita: 'Berita Akademik',
};

export const CURRICULUM_TYPE_LABELS: Record<string, string> = {
  ksp: 'Kurikulum Satuan Pendidikan',
  struktur: 'Struktur Kurikulum',
  kalender_pendidikan: 'Kalender Pendidikan',
  mapel: 'Mata Pelajaran',
  guru: 'Data Guru',
  pembagian_tugas: 'Pembagian Tugas Mengajar',
  jadwal: 'Jadwal Pelajaran',
  cp: 'Capaian Pembelajaran',
  atp: 'Alur Tujuan Pembelajaran',
  perangkat: 'Perangkat Pembelajaran',
  kebijakan: 'Dokumen Kebijakan',
  perubahan: 'Perubahan Kurikulum',
};

export const JOURNAL_TYPE_LABELS: Record<string, string> = {
  jurnal: 'Jurnal Harian',
  kegiatan: 'Catatan Kegiatan',
  rapat: 'Catatan Rapat',
  keputusan: 'Keputusan',
  arahan: 'Arahan',
  masalah: 'Permasalahan',
  tindak_lanjut: 'Tindak Lanjut',
  pribadi: 'Catatan Pribadi',
  penting: 'Catatan Penting',
  pengingat: 'Pengingat',
};

export const OBSERVATION_TYPE_LABELS: Record<string, string> = {
  observasi_kelas: 'Observasi Kelas',
  telaah_perangkat: 'Telaah Perangkat',
  pendampingan: 'Pendampingan',
  kombel: 'Komunitas Belajar',
};

export const ARCHIVE_CATEGORIES = [
  'Surat',
  'SK',
  'Notulen',
  'Berita Acara',
  'Laporan',
  'Instrumen',
  'Dokumen Kurikulum',
  'Dokumen Asesmen',
  'Dokumentasi Kegiatan',
  'Bukti Dukung',
  'Dokumen Lainnya',
];

export const DOWNLOAD_CATEGORY_LABELS: Record<string, string> = {
  kalender_program: 'Kalender Program',
  surat_edaran: 'Surat Edaran',
  panduan: 'Panduan Akademik',
  formulir: 'Formulir & Format',
  pengumuman: 'Pengumuman',
  media: 'Media & Video',
  lainnya: 'Dokumen Lainnya',
};

export const DOWNLOAD_SOURCE_LABELS: Record<string, string> = {
  upload: 'Berkas Unggahan',
  gdrive: 'Tautan Google Drive',
  youtube: 'Video YouTube',
  url: 'Tautan Eksternal',
  ai_doc: 'Dokumen Buatan (PDF)',
};
