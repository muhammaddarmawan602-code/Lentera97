import { Timestamp } from 'firebase/firestore';

export type UserRole = 'owner' | 'admin' | 'editor' | 'viewer';

export type ModuleKey =
  | 'dashboard'
  | 'kalender'
  | 'program'
  | 'tugas'
  | 'kurikulum'
  | 'asesmen'
  | 'pemantauan'
  | 'analisis'
  | 'file'
  | 'buku_kerja'
  | 'arsip'
  | 'laporan'
  | 'persetujuan'
  | 'linimasa'
  | 'publikasi'
  | 'unduhan'
  | 'statistik'
  | 'rapor_pendidikan'
  | 'asisten_ai'
  | 'pengaturan'
  | 'bantuan';

export interface UserProfile {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  title?: string;
  role: UserRole;
  active: boolean;
  photoURL?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Invitation {
  id: string;
  email: string;
  displayName?: string;
  title?: string;
  role: Exclude<UserRole, 'owner'>;
  status: 'menunggu' | 'diterima' | 'dicabut';
  invitedByUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AcademicYear {
  id: string;
  label: string;
  startDate: string;
  endDate: string;
  status: 'aktif' | 'arsip' | 'terkunci';
  isCurrent: boolean;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Semester {
  id: string;
  academicYearId: string;
  name: 'Semester 1' | 'Semester 2';
  startDate: string;
  endDate: string;
  status: 'aktif' | 'arsip' | 'terkunci';
  isCurrent: boolean;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type ProgramStatus =
  | 'belum_dimulai'
  | 'sedang_berjalan'
  | 'menunggu'
  | 'selesai'
  | 'ditunda'
  | 'dibatalkan';

export interface AcademicProgram {
  id: string;
  name: string;
  background?: string;
  objective?: string;
  targetAudience?: string;
  indicators?: string;
  targetValue?: string;
  scheduleStart?: string;
  scheduleEnd?: string;
  picName?: string;
  budget?: number;
  status: ProgramStatus;
  progress: number;
  challenges?: string;
  solutions?: string;
  evaluation?: string;
  followUp?: string;
  linkedFileIds?: string[];
  academicYearId: string;
  semesterId: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CalendarEvent {
  id: string;
  title: string;
  description?: string;
  date: string;
  endDate?: string;
  startTime?: string;
  endTime?: string;
  location?: string;
  picName?: string;
  participants?: string;
  category: string;
  status: 'direncanakan' | 'berjalan' | 'selesai' | 'ditunda';
  recurrence?: 'tidak' | 'mingguan' | 'bulanan';
  programId?: string;
  academicYearId: string;
  semesterId: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AcademicTask {
  id: string;
  title: string;
  description?: string;
  assigneeName?: string;
  assigneeEmail?: string;
  assignerName?: string;
  startDate?: string;
  dueDate: string;
  priority: 'rendah' | 'sedang' | 'tinggi' | 'mendesak';
  status: 'belum' | 'dikerjakan' | 'pemeriksaan' | 'selesai' | 'terlambat';
  programId?: string;
  notes?: string;
  academicYearId: string;
  semesterId: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type CurriculumItemType =
  | 'ksp'
  | 'struktur'
  | 'kalender_pendidikan'
  | 'mapel'
  | 'guru'
  | 'pembagian_tugas'
  | 'jadwal'
  | 'cp'
  | 'atp'
  | 'perangkat'
  | 'kebijakan'
  | 'perubahan';

export interface CurriculumItem {
  id: string;
  itemType: CurriculumItemType;
  title: string;
  code?: string;
  gradeLevel?: string;
  subjectName?: string;
  teacherName?: string;
  hoursPerWeek?: number;
  description?: string;
  scope: 'berkelanjutan' | 'tahunan' | 'semesteran';
  status: 'aktif' | 'draf' | 'arsip';
  linkedFileIds?: string[];
  academicYearId: string;
  semesterId: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AssessmentClassStat {
  className: string;
  count: number;
  average: number;
  masteryRate: number;
}

export interface AssessmentRecord {
  id: string;
  title: string;
  assessmentType: 'formatif' | 'sumatif' | 'asas' | 'tka';
  subjectName: string;
  gradeLevel: string;
  date?: string;
  sourceFileName?: string;
  uploadedByName?: string;
  totalMurid?: number;
  kkm?: number;
  averageScore?: number;
  highestScore?: number;
  lowestScore?: number;
  masteryRate?: number;
  classBreakdown?: AssessmentClassStat[];
  evaluationNotes?: string;
  followUpPlan?: string;
  academicYearId: string;
  semesterId: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SupervisionRecord {
  id: string;
  teacherName: string;
  subjectName?: string;
  className?: string;
  date: string;
  observationType: 'observasi_kelas' | 'telaah_perangkat' | 'pendampingan' | 'kombel';
  focusArea?: string;
  strengths?: string;
  findings?: string;
  recommendation?: string;
  coachingPlan?: string;
  followUpStatus: 'dijadwalkan' | 'berjalan' | 'selesai';
  academicYearId: string;
  semesterId: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FileAsset {
  id: string;
  name: string;
  description?: string;
  category: string;
  folder?: string;
  format?: string;
  sizeBytes?: number;
  sourceType: 'lokal' | 'gdrive' | 'youtube' | 'url';
  storageMechanism: 'tautan_eksternal' | 'internal' | 'sinkronisasi';
  url?: string;
  externalId?: string;
  summary?: string;
  tags?: string[];
  accessLevel: 'internal' | 'terbatas' | 'privat' | 'publik';
  isFavorite?: boolean;
  version?: number;
  uploadedByName?: string;
  academicYearId: string;
  semesterId: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type JournalEntryType =
  | 'jurnal'
  | 'kegiatan'
  | 'rapat'
  | 'keputusan'
  | 'arahan'
  | 'masalah'
  | 'tindak_lanjut'
  | 'pribadi'
  | 'penting'
  | 'pengingat';

export interface WorkJournal {
  id: string;
  entryType: JournalEntryType;
  title: string;
  content: string;
  date: string;
  isPrivate: boolean;
  reminderDate?: string;
  academicYearId: string;
  semesterId: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type DocumentWorkflowStatus =
  | 'draf'
  | 'diajukan'
  | 'pemeriksaan'
  | 'revisi'
  | 'disetujui'
  | 'diterbitkan'
  | 'diarsipkan';

export interface ReportDocument {
  id: string;
  title: string;
  reportType: string;
  content: string;
  dataSources?: string;
  status: DocumentWorkflowStatus;
  reviewNotes?: string;
  approvedByName?: string;
  paperSize?: string;
  orientation?: 'portrait' | 'landscape';
  academicYearId: string;
  semesterId: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type PublicationCategory =
  | 'profil'
  | 'program_unggulan'
  | 'inovasi'
  | 'dokumentasi'
  | 'capaian'
  | 'prestasi'
  | 'berita';

export interface PublicationDraft {
  id: string;
  title: string;
  category: PublicationCategory;
  excerpt: string;
  content: string;
  coverImageUrl?: string;
  status: 'draf' | 'pemeriksaan' | 'disetujui' | 'diterbitkan' | 'diarsipkan';
  reviewNotes?: string;
  authorName?: string;
  academicYearId: string;
  semesterId: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PublicPublication {
  id: string;
  title: string;
  category: PublicationCategory;
  excerpt: string;
  content: string;
  coverImageUrl?: string;
  status: 'diterbitkan';
  publishedAt?: Timestamp;
  academicYearLabel?: string;
  authorUnit?: string;
  ownerId: string;
}

export type DownloadCategory =
  | 'kalender_program'
  | 'surat_edaran'
  | 'panduan'
  | 'formulir'
  | 'pengumuman'
  | 'media'
  | 'lainnya';

export type DownloadSourceType = 'upload' | 'gdrive' | 'youtube' | 'url' | 'ai_doc';

export interface DownloadItem {
  id: string;
  title: string;
  description?: string;
  category: DownloadCategory;
  sourceType: DownloadSourceType;
  storageMechanism?: 'tautan_eksternal' | 'internal' | 'dokumen_ai';
  url?: string;
  externalId?: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  fileDataUrl?: string;
  content?: string;
  docTemplateType?: string;
  status: 'draf' | 'diterbitkan' | 'diarsipkan';
  authorName?: string;
  academicYearId: string;
  semesterId: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PublicDownload {
  id: string;
  title: string;
  description?: string;
  category: DownloadCategory;
  sourceType: DownloadSourceType;
  storageMechanism?: 'tautan_eksternal' | 'internal' | 'dokumen_ai';
  url?: string;
  externalId?: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  fileDataUrl?: string;
  content?: string;
  docTemplateType?: string;
  status: 'diterbitkan';
  publishedAt?: Timestamp;
  academicYearLabel?: string;
  authorUnit?: string;
  ownerId: string;
}

export interface SchoolStats {
  id: string;
  schoolName: string;
  npsn: string;
  status: string;
  accreditation: string;
  curriculum: string;
  scheduleType?: string;
  address?: string;
  district?: string;
  city?: string;
  province?: string;
  postalCode?: string;
  sourceUrl?: string;
  lastSourceLabel?: string;
  totalStudents: number;
  maleStudents: number;
  femaleStudents: number;
  grade7Students?: number;
  grade8Students?: number;
  grade9Students?: number;
  teachers: number;
  staff: number;
  rombel: number;
  classrooms: number;
  labs: number;
  libraries: number;
  landAreaSqm?: number;
  electricPowerVa?: number;
  internetType?: string;
  notes?: string;
  updatedByName?: string;
  updatedAt?: Timestamp;
}

export interface QuickNote {
  id: string;
  content: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ActivityLog {
  id: string;
  actorUid: string;
  actorName: string;
  action: string;
  module: string;
  targetTitle: string;
  createdAt?: Timestamp;
}

export interface BackupLog {
  id: string;
  actorUid: string;
  actorName: string;
  scope: string;
  itemCount: number;
  format: string;
  createdAt?: Timestamp;
}

export interface PdfExportSettings {
  paperSize: 'A4' | 'A3' | 'F4' | 'Letter' | 'Custom';
  customWidthMm: number;
  customHeightMm: number;
  orientation: 'portrait' | 'landscape';
  marginTopMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  marginRightMm: number;
  showHeader: boolean;
  showLogo: boolean;
  unitIdentity: string;
  showFooter: boolean;
  pageNumberPosition: 'kiri' | 'tengah' | 'kanan';
  academicYearLabel: string;
  // Kustomisasi kop surat & tanda tangan (opsional agar kompatibel dengan pemanggil lain)
  headerAgencyLine?: string;
  headerSubAgencyLine?: string;
  schoolName?: string;
  schoolAddress?: string;
  schoolContact?: string;
  headerLayout?: 'tengah' | 'kiri';
  headerRuleStyle?: 'ganda' | 'aksen_emas' | 'tunggal';
  customLogoDataUrl?: string;
  repeatHeaderOnAllPages?: boolean;
  showSignatureBlock?: boolean;
  signatureLocation?: string;
  signatureDate?: string;
  principalTitle?: string;
  principalName?: string;
  principalNip?: string;
  authorTitle?: string;
  authorName?: string;
  authorNip?: string;
  // Tanda tangan digital interaktif & stempel resmi sekolah
  signatureLayout?: 'keduanya' | 'kepsek_saja' | 'wakasek_saja';
  principalSignatureDataUrl?: string;
  authorSignatureDataUrl?: string;
  showStamp?: boolean;
  stampMode?: 'otomatis' | 'unggah';
  stampCustomDataUrl?: string;
  stampTopText?: string;
  stampCenterText?: string;
  stampBottomText?: string;
  stampColor?: string;
  stampOpacity?: number;
  stampPosition?: 'kiri' | 'kanan';
  stampSizeMm?: number;
}

export interface RaporRawIndicator {
  code: string;
  indicator: string;
  level: 1 | 2;
  scoreN: string;
  scorePrev: string;
  delta: string;
  deltaNumeric: number | null;
  statusLabel: string;
  definition?: string;
}

export interface RaporRecommendationRow {
  identification: string;
  rootCause: string;
  benahiActivity: string;
  inspiration: string;
  arkasActivity: string;
}

export interface RaporIrbRow {
  code: string;
  indicator: string;
  status: string;
  scoreN: string;
  scorePrev: string;
  delta: string;
  trendLabel: string;
  rootCause: string;
  academicAnalysis: string;
}

export interface RaporPillarRow {
  pillar: string;
  targetIndicators: string;
  strategies: string;
  scheduleAndActor: string;
  measurableTarget: string;
}

export interface RaporRkjpRow {
  no: number;
  identification: string;
  rootCause: string;
  benahiActivity: string;
  implementationExplanation: string;
  needsBudget: string;
}

export interface RaporArkasRow {
  no: number;
  benahiActivity: string;
  implementationExplanation: string;
  officialArkasName: string;
  itemDescription: string;
  month: string;
  volumeUnit: string;
  estimatedTotal: number;
}

export interface RaporAnalysisDocument {
  metadata: {
    schoolName: string;
    level: string;
    reportYear: number;
    targetYear: number;
    updatedDate: string;
    focusProgram: string;
    sourceLabel: string;
  };
  executiveSummary: string[];
  irbMatrix: RaporIrbRow[];
  fourPillars: RaporPillarRow[];
  rkjpRows: RaporRkjpRow[];
  arkasRows: RaporArkasRow[];
  budgetNote: string;
  totalEstimatedBudget: number;
  implementationNotes: string[];
  generatedAt?: string;
}

export interface RaporPendidikanRecord {
  id: string;
  title: string;
  schoolName: string;
  level: string;
  reportYear: number;
  targetYear: number;
  sourceFileName: string;
  sourceUrl?: string;
  sourceType: 'excel' | 'gdrive';
  committeeChairName?: string;
  budgetCeiling?: number;
  analysisJson: string;
  rawIndicatorsJson: string;
  rawCount: number;
  ownerId: string;
  createdByName?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

