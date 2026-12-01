export type RoleType =
  | 'super_admin'
  | 'admin_lembaga'
  | 'kepala_lembaga'
  | 'guru'
  | 'bendahara';

export type PublicationStatus =
  | 'draf'
  | 'menunggu_validasi'
  | 'disetujui'
  | 'dipublikasikan';

export type PortalVerificationMode = 'nis' | 'open';

export type InstitutionId = 'tkq' | 'sdit' | 'mdtu';
export type InstitutionScope = 'all' | InstitutionId;

export type NavSection =
  | 'dashboard-utama'
  | 'dashboard-lembaga'
  | 'master-siswa'
  | 'master-guru'
  | 'master-kelas'
  | 'master-mapel'
  | 'master-tahun'
  | 'prestasi-dashboard'
  | 'prestasi-data'
  | 'prestasi-validasi'
  | 'prestasi-riwayat'
  | 'tahfidz-dashboard'
  | 'tahfidz-tracking'
  | 'tahfidz-target'
  | 'tahfidz-riwayat'
  | 'akademik-dashboard'
  | 'akademik-input'
  | 'akademik-rekap'
  | 'akademik-validasi'
  | 'akademik-publikasi'
  | 'akademik-riwayat'
  | 'keuangan-dashboard'
  | 'keuangan-pengaturan-spp'
  | 'keuangan-tagihan'
  | 'keuangan-pembayaran'
  | 'keuangan-riwayat'
  | 'keuangan-tunggakan'
  | 'keuangan-whatsapp'
  | 'keuangan-pemasukan'
  | 'keuangan-pengeluaran'
  | 'keuangan-laporan'
  | 'portal-pengaturan'
  | 'portal-orangtua'
  | 'laporan-siswa'
  | 'laporan-guru'
  | 'laporan-prestasi'
  | 'laporan-tahfidz'
  | 'laporan-akademik'
  | 'laporan-spp'
  | 'laporan-keuangan'
  | 'laporan-gabungan'
  | 'pengaturan-pengguna'
  | 'pengaturan-akses'
  | 'pengaturan-lembaga'
  | 'pengaturan-tahun'
  | 'pengaturan-tahfidz'
  | 'pengaturan-keuangan'
  | 'pengaturan-whatsapp'
  | 'pengaturan-aplikasi'
  | 'pengaturan-log';

export interface AdminPermissions {
  canAccessFinance?: boolean;
  canApprovePublications?: boolean;
  canManagePortal?: boolean;
}

export interface UserProfile {
  uid: string;
  email: string;
  username?: string;
  displayName: string;
  role: RoleType;
  institutionId: InstitutionScope;
  permissions?: AdminPermissions;
  assignedClassIds?: string[];
  teacherId?: string;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserInvite {
  email: string;
  username?: string;
  displayName: string;
  role: RoleType;
  institutionId: InstitutionScope;
  permissions?: AdminPermissions;
  assignedClassIds?: string[];
  isActive: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GradeWeights {
  task: number;
  practice: number;
  exam: number;
}

export interface Institution {
  id: InstitutionId;
  code: string;
  name: string;
  level: string;
  headName?: string;
  phone?: string;
  address?: string;
  openingBalance: number;
  gradeWeights: GradeWeights;
  portalVerificationMode?: PortalVerificationMode;
  updatedAt?: unknown;
}

export interface AcademicYear {
  id: string;
  name: string;
  semester: 'Ganjil' | 'Genap';
  isActive: boolean;
  isArchived?: boolean;
  startDate?: string;
  endDate?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClassRoom {
  id: string;
  institutionId: InstitutionId;
  name: string;
  level?: string;
  homeroomTeacherId?: string;
  homeroomTeacherName?: string;
  academicYearId?: string;
  capacity?: number;
  status?: 'aktif' | 'arsip';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Teacher {
  id: string;
  institutionId: InstitutionId;
  nip?: string;
  fullName: string;
  gender: 'L' | 'P';
  phone?: string;
  email?: string;
  position?: string;
  specialization?: string;
  subjectIds?: string[];
  classIds?: string[];
  isTahfidzMentor?: boolean;
  status: 'aktif' | 'nonaktif';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Student {
  id: string;
  institutionId: InstitutionId;
  classId: string;
  className?: string;
  noInduk?: string;
  nis: string;
  nisn?: string;
  fullName: string;
  gender: 'L' | 'P';
  birthPlace?: string;
  birthDate?: string;
  address?: string;
  fatherName?: string;
  motherName?: string;
  parentName?: string;
  parentPhone?: string;
  entryYear?: number;
  status: 'aktif' | 'lulus' | 'pindah' | 'nonaktif';
  photoAttachmentId?: string;
  portalEnabled?: boolean;
  portalConsent?: boolean;
  portalPublishGrades?: boolean;
  portalPublishAchievements?: boolean;
  portalPublishTahfidz?: boolean;
  portalVisibleSemesters?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Subject {
  id: string;
  institutionId: InstitutionId;
  code?: string;
  name: string;
  category: 'Umum' | 'Keagamaan' | 'Tahfidz' | 'Muatan Lokal';
  kkm: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AchievementLevel =
  | 'internal'
  | 'kecamatan'
  | 'kabupaten'
  | 'provinsi'
  | 'nasional'
  | 'internasional';

export type AchievementRank =
  | 'juara_1'
  | 'juara_2'
  | 'juara_3'
  | 'harapan'
  | 'finalis'
  | 'peserta';

export interface Achievement {
  id: string;
  institutionId: InstitutionId;
  studentId: string;
  studentName?: string;
  classId?: string;
  className?: string;
  activityName: string;
  category: string;
  level: AchievementLevel;
  rank: AchievementRank;
  eventDate: string;
  organizer?: string;
  notes?: string;
  attachmentId?: string;
  attachmentUrl?: string;
  publicationStatus?: PublicationStatus;
  validatedAt?: string;
  validatedBy?: string;
  publishedAt?: string;
  publishedBy?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TahfidzTarget {
  id: string;
  institutionId: InstitutionId;
  classId?: string;
  className?: string;
  studentId?: string;
  studentName?: string;
  targetName: string;
  targetJuzCount?: number;
  targetSurahCount?: number;
  targetAyatCount: number;
  description?: string;
  academicYearId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type TahfidzActivityType = 'ziyadah' | 'murajaah' | 'tasmi';
export type TahfidzQuality = 'Mumtaz' | 'Jayyid Jiddan' | 'Jayyid' | 'Maqbul' | 'Perlu Pembinaan';

export interface TahfidzRecord {
  id: string;
  institutionId: InstitutionId;
  studentId: string;
  studentName?: string;
  classId?: string;
  className?: string;
  teacherId?: string;
  teacherName?: string;
  academicYearId?: string;
  depositDate: string;
  juz: number;
  surahNumber: number;
  surahName: string;
  ayahStart: number;
  ayahEnd: number;
  ayahCount: number;
  activityType: TahfidzActivityType;
  quality: TahfidzQuality;
  achievementStatus: 'tervalidasi' | 'perlu_ulang';
  notes?: string;
  approvedNotes?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Grade {
  id: string;
  institutionId: InstitutionId;
  studentId: string;
  studentName?: string;
  classId?: string;
  className?: string;
  academicYearId: string;
  academicYearName?: string;
  semester: 'Ganjil' | 'Genap';
  subjectId: string;
  subjectName?: string;
  taskScore: number;
  practiceScore: number;
  examScore: number;
  finalScore: number;
  predicate?: string;
  notes?: string;
  learningDescription?: string;
  publicationStatus?: PublicationStatus;
  validatedAt?: string;
  validatedBy?: string;
  publishedAt?: string;
  publishedBy?: string;
  teacherId?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudentReport {
  id: string;
  institutionId: InstitutionId;
  studentId: string;
  studentName?: string;
  classId?: string;
  className?: string;
  academicYearId: string;
  academicYearName?: string;
  semester: 'Ganjil' | 'Genap';
  status: 'draf' | 'diterbitkan';
  averageScore: number;
  subjectCount: number;
  tahfidzAyat?: number;
  achievementCount?: number;
  homeroomNotes?: string;
  issuedAt?: string;
  issuedByName?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ParentAnnouncement {
  id: string;
  institutionId: InstitutionId;
  targetScope: 'institution' | 'class' | 'student';
  targetClassId?: string;
  targetStudentId?: string;
  title: string;
  message: string;
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ParentPortalDirectoryEntry {
  studentId: string;
  institutionId: InstitutionId;
  institutionName: string;
  classId: string;
  className: string;
  fullName: string;
  academicYearName?: string;
  entryYear?: number;
  portalEnabled: boolean;
  verificationMode: PortalVerificationMode;
  hasNoInduk?: boolean;
  publishedGradesCount?: number;
  publishedAchievementsCount?: number;
  publishedReportsCount?: number;
  updatedAt?: unknown;
}

export interface ParentPortalGradeItem {
  id: string;
  academicYearId: string;
  academicYearName: string;
  semester: 'Ganjil' | 'Genap';
  subjectId: string;
  subjectName: string;
  kkm: number;
  taskScore: number;
  practiceScore: number;
  examScore: number;
  finalScore: number;
  predicate?: string;
  notes?: string;
  learningDescription?: string;
  publishedAt?: string;
}

export interface ParentPortalAchievementItem {
  id: string;
  activityName: string;
  category: string;
  level: AchievementLevel;
  rank: AchievementRank;
  eventDate: string;
  organizer?: string;
  notes?: string;
  publicAttachmentId?: string;
  attachmentUrl?: string;
  publishedAt?: string;
}

export interface ParentPortalReportItem {
  id: string;
  academicYearId: string;
  academicYearName: string;
  semester: 'Ganjil' | 'Genap';
  averageScore: number;
  subjectCount: number;
  tahfidzAyat: number;
  achievementCount: number;
  homeroomNotes?: string;
  issuedAt: string;
  issuedByName: string;
}

export interface ParentPortalNotificationItem {
  id: string;
  type: 'nilai' | 'rapor' | 'prestasi' | 'pengumuman';
  title: string;
  message: string;
  createdAt: string;
  referenceId?: string;
  semesterLabel?: string;
}

export interface ParentPortalProfile {
  portalKey: string;
  studentId: string;
  institutionId: InstitutionId;
  institutionName: string;
  classId: string;
  className: string;
  academicYearName?: string;
  fullName: string;
  gender: 'L' | 'P';
  entryYear?: number;
  status: Student['status'];
  parentName?: string;
  homeroomTeacherName?: string;
  photoPublicAttachmentId?: string;
  portalConsent?: boolean;
  publicationControls?: {
    showGrades: boolean;
    showAchievements: boolean;
    showTahfidz: boolean;
    visibleSemesters?: string[];
  };
  tahfidzSummary: {
    uniqueAyahs: number;
    completedSurahsCount: number;
    juzEquivalent: number;
    targetAyatCount: number;
    targetProgressPct: number;
    reachedTarget: boolean;
    recentDeposits: Array<{
      id: string;
      depositDate: string;
      surahName: string;
      ayahStart: number;
      ayahEnd: number;
      activityType: TahfidzActivityType;
      quality: TahfidzQuality;
      approvedNotes?: string;
    }>;
  };
  publishedGrades: ParentPortalGradeItem[];
  publishedAchievements: ParentPortalAchievementItem[];
  publishedReports: ParentPortalReportItem[];
  notifications: ParentPortalNotificationItem[];
  updatedAt?: unknown;
}

export interface FinancialCategory {
  id: string;
  institutionId: InstitutionScope;
  type: 'pemasukan' | 'pengeluaran' | 'tagihan_siswa';
  name: string;
  description?: string;
  defaultAmount?: number;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type PaymentMethod = 'Tunai' | 'Transfer Bank' | 'QRIS' | 'Lainnya';

export interface FinancialTransaction {
  id: string;
  transactionNumber: string;
  institutionId: InstitutionId;
  transactionDate: string;
  type: 'pemasukan' | 'pengeluaran';
  categoryId?: string;
  categoryName: string;
  description?: string;
  amount: number;
  paymentMethod: PaymentMethod;
  officerName: string;
  attachmentId?: string;
  status: 'sah' | 'dibatalkan';
  relatedPaymentId?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SppConfig {
  id: string;
  institutionId: InstitutionId;
  scope: 'lembaga' | 'kelas' | 'siswa';
  classId?: string;
  className?: string;
  studentId?: string;
  studentName?: string;
  academicYearId?: string;
  academicYearName?: string;
  billTypeName: string;
  nominal: number;
  discountAmount?: number;
  isExempt?: boolean;
  startMonth?: number;
  startYear?: number;
  dueDay?: number;
  isActive: boolean;
  notes?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudentBill {
  id: string;
  institutionId: InstitutionId;
  studentId: string;
  studentName?: string;
  noInduk?: string;
  nis?: string;
  classId?: string;
  className?: string;
  academicYearId?: string;
  billTypeId?: string;
  billTypeName: string;
  period?: string;
  billMonth?: number;
  billYear?: number;
  billAmount: number;
  discountAmount?: number;
  isExempt?: boolean;
  sppConfigId?: string;
  paidAmount: number;
  remainingAmount: number;
  status: 'lunas' | 'sebagian' | 'belum_lunas' | 'dibatalkan';
  dueDate?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Payment {
  id: string;
  paymentNumber: string;
  institutionId: InstitutionId;
  billId: string;
  studentId: string;
  studentName?: string;
  nis?: string;
  className?: string;
  billTypeName?: string;
  amount: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  officerName: string;
  notes?: string;
  attachmentId?: string;
  transactionId?: string;
  status: 'sah' | 'dibatalkan';
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type WhatsAppReminderStatus =
  | 'pesan_disiapkan'
  | 'whatsapp_dibuka'
  | 'dikonfirmasi_terkirim'
  | 'sudah_ditanggapi'
  | 'tindak_lanjut';

export type WhatsAppTemplateType = 'umum' | 'belum_tercatat' | 'sebagian' | 'custom';

export interface WhatsAppReminderLog {
  id: string;
  institutionId: InstitutionId;
  billId?: string;
  studentId: string;
  studentName: string;
  parentName?: string;
  phoneTarget: string;
  periodLabel: string;
  officerId: string;
  officerName: string;
  templateType: WhatsAppTemplateType;
  messagePreview: string;
  status: WhatsAppReminderStatus;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppSettings {
  id: string;
  appName: string;
  waTemplates: {
    umum: string;
    belum_tercatat: string;
    sebagian: string;
  };
  defaultPortalConsentRequired?: boolean;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface ActivityLog {
  id: string;
  institutionId: InstitutionScope;
  userId: string;
  userName: string;
  userRole: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'IMPORT' | 'EXPORT' | 'AUTH' | 'SETTINGS';
  module: string;
  targetId?: string;
  description: string;
  createdAt?: unknown;
}

export interface Attachment {
  id: string;
  institutionId: InstitutionId;
  module: 'achievement' | 'transaction' | 'payment_proof' | 'student_photo';
  fileName: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
  dataUrl: string;
  uploadedBy: string;
  createdAt?: unknown;
}

export const ROLE_LABELS: Record<RoleType, string> = {
  super_admin: 'Super Admin',
  admin_lembaga: 'Admin Lembaga',
  kepala_lembaga: 'Kepala Lembaga',
  guru: 'Guru / Pembimbing',
  bendahara: 'Bendahara (Legacy)',
};

export const PUBLICATION_STATUS_LABELS: Record<PublicationStatus, string> = {
  draf: 'Draf',
  menunggu_validasi: 'Menunggu Validasi',
  disetujui: 'Disetujui',
  dipublikasikan: 'Dipublikasikan',
};

export const WA_REMINDER_STATUS_LABELS: Record<WhatsAppReminderStatus, string> = {
  pesan_disiapkan: 'Pesan Disiapkan',
  whatsapp_dibuka: 'WhatsApp Dibuka',
  dikonfirmasi_terkirim: 'Dikonfirmasi Terkirim',
  sudah_ditanggapi: 'Sudah Ditanggapi',
  tindak_lanjut: 'Sudah Tindak Lanjut',
};

export const DEFAULT_WA_TEMPLATES: AppSettings['waTemplates'] = {
  umum: `Assalamu'alaikum warahmatullahi wabarakatuh.

Yth. Bapak/Ibu [Nama Orang Tua].

Mohon izin, kami dari bagian administrasi Rumah Qur'an Temi ingin menyampaikan informasi mengenai administrasi pendidikan ananda [Nama Siswa] untuk periode [Bulan/Tahun].

Berdasarkan catatan administrasi kami, pembayaran SPP untuk periode tersebut saat ini belum tercatat lunas.

Apabila Bapak/Ibu telah melakukan pembayaran, kami mohon kesediaannya untuk menginformasikan atau mengirimkan bukti pembayaran agar dapat kami periksa kembali.

Apabila belum sempat melakukan pembayaran, Bapak/Ibu dapat menghubungi kami apabila memerlukan informasi lebih lanjut.

Terima kasih atas perhatian, kepercayaan, dan kerja sama Bapak/Ibu dalam mendukung pendidikan ananda.

Semoga Allah SWT senantiasa memberikan kemudahan dan keberkahan bagi keluarga kita.

Wassalamu'alaikum warahmatullahi wabarakatuh.

Hormat kami,
Administrasi Rumah Qur'an Temi.`,
  belum_tercatat: `Assalamu'alaikum warahmatullahi wabarakatuh.

Yth. Bapak/Ibu [Nama Orang Tua].

Mohon izin menghubungi Bapak/Ibu. Kami ingin melakukan konfirmasi administrasi pembayaran SPP ananda [Nama Siswa] untuk periode [Bulan/Tahun].

Saat ini pembayaran tersebut belum terlihat pada rekap administrasi kami.

Barangkali Bapak/Ibu sudah melakukan pembayaran, namun bukti atau informasinya belum kami terima.

Apabila berkenan, mohon bantuannya untuk mengirimkan informasi pembayaran agar dapat kami sesuaikan dengan catatan administrasi.

Terima kasih banyak atas perhatian dan kerja sama Bapak/Ibu.

Wassalamu'alaikum warahmatullahi wabarakatuh.

Administrasi Rumah Qur'an Temi.`,
  sebagian: `Assalamu'alaikum warahmatullahi wabarakatuh.

Yth. Bapak/Ibu [Nama Orang Tua].

Mohon izin menyampaikan informasi administrasi pembayaran SPP ananda [Nama Siswa].

Berdasarkan catatan kami, pembayaran untuk periode [Bulan/Tahun] telah kami terima sebesar [Jumlah Pembayaran], dan masih terdapat sisa administrasi sebesar [Sisa Pembayaran].

Informasi ini kami sampaikan sebagai konfirmasi agar catatan administrasi kita tetap sesuai.

Apabila terdapat perbedaan catatan atau Bapak/Ibu ingin melakukan konfirmasi, kami dengan senang hati siap membantu.

Terima kasih atas perhatian dan kerja sama Bapak/Ibu.

Semoga Allah SWT senantiasa memberikan keberkahan.

Wassalamu'alaikum warahmatullahi wabarakatuh.

Administrasi Rumah Qur'an Temi.`,
};

export const INSTITUTION_LIST: Array<{
  id: InstitutionId;
  code: string;
  name: string;
  shortName: string;
  level: string;
}> = [
  {
    id: 'tkq',
    code: 'TKQ',
    name: "TKQ Rumah Qur'an Temi",
    shortName: 'TKQ Temi',
    level: 'Taman Kanak-kanak Qur\'an',
  },
  {
    id: 'sdit',
    code: 'SDIT',
    name: 'SDIT H. Maksudi Temi',
    shortName: 'SDIT Maksudi',
    level: 'Sekolah Dasar Islam Terpadu',
  },
  {
    id: 'mdtu',
    code: 'MDTU',
    name: "MDTU Qur'ani Temi",
    shortName: 'MDTU Qur\'ani',
    level: 'Madrasah Diniyah Takmiliyah Ula',
  },
];

export const INSTITUTION_NAME_MAP: Record<InstitutionScope, string> = {
  all: "Semua Lembaga (Rumah Qur'an Temi)",
  tkq: "TKQ Rumah Qur'an Temi",
  sdit: 'SDIT H. Maksudi Temi',
  mdtu: "MDTU Qur'ani Temi",
};

export const RANK_LABELS: Record<AchievementRank, string> = {
  juara_1: 'Juara 1',
  juara_2: 'Juara 2',
  juara_3: 'Juara 3',
  harapan: 'Juara Harapan',
  finalis: 'Finalis',
  peserta: 'Peserta / Delegasi',
};

export const LEVEL_LABELS: Record<AchievementLevel, string> = {
  internal: 'Internal Lembaga',
  kecamatan: 'Kecamatan',
  kabupaten: 'Kabupaten / Kota',
  provinsi: 'Provinsi',
  nasional: 'Nasional',
  internasional: 'Internasional',
};

export function computeGradePredicate(score: number): string {
  if (score >= 90) return 'A (Mumtaz)';
  if (score >= 80) return 'B (Baik)';
  if (score >= 70) return 'C (Cukup)';
  return 'D (Bimbingan)';
}
