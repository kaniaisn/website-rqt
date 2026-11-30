import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  getDocs,
  query,
  where,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AcademicYear,
  Achievement,
  ActivityLog,
  Attachment,
  ClassRoom,
  Grade,
  Institution,
  InstitutionId,
  InstitutionScope,
  ParentAnnouncement,
  ParentPortalAchievementItem,
  ParentPortalDirectoryEntry,
  ParentPortalGradeItem,
  ParentPortalNotificationItem,
  ParentPortalProfile,
  ParentPortalReportItem,
  PaymentMethod,
  PortalVerificationMode,
  RoleType,
  Student,
  StudentBill,
  StudentReport,
  Subject,
  TahfidzRecord,
  TahfidzTarget,
  INSTITUTION_LIST,
  INSTITUTION_NAME_MAP,
  LEVEL_LABELS,
  RANK_LABELS,
} from '../types';
import { computeStudentTahfidzSummary } from '../utils/quranData';

export function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function cleanUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== '') {
      out[k] = v;
    }
  }
  return out as T;
}

export function stripUndefinedOnly<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out as T;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

export async function recordActivityLog(params: {
  institutionId: InstitutionScope;
  userId: string;
  userName: string;
  userRole: string;
  action: ActivityLog['action'];
  module: string;
  targetId?: string;
  description: string;
}): Promise<void> {
  const id = generateDocId('log');
  try {
    await setDoc(
      doc(db, 'activity_logs', id),
      cleanUndefined({
        institutionId: params.institutionId,
        userId: params.userId,
        userName: params.userName.slice(0, 120),
        userRole: params.userRole,
        action: params.action,
        module: params.module,
        targetId: params.targetId,
        description: params.description.slice(0, 500),
        createdAt: serverTimestamp(),
      })
    );
  } catch (err) {
    console.warn('Gagal mencatat log aktivitas:', err);
  }
}

export async function createDocument(
  collectionName: string,
  id: string,
  data: Record<string, unknown>
): Promise<string> {
  try {
    await setDoc(
      doc(db, collectionName, id),
      cleanUndefined({
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${collectionName}/${id}`);
  }
}

export async function updateDocument(
  collectionName: string,
  id: string,
  data: Record<string, unknown>
): Promise<void> {
  try {
    await updateDoc(
      doc(db, collectionName, id),
      stripUndefinedOnly({
        ...data,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${collectionName}/${id}`);
  }
}

export async function deleteDocument(collectionName: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, collectionName, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${collectionName}/${id}`);
  }
}

export async function saveAcademicYearAtomically(params: {
  id?: string;
  name: string;
  semester: 'Ganjil' | 'Genap';
  isActive: boolean;
  startDate?: string;
  endDate?: string;
  existingYears: AcademicYear[];
}): Promise<string> {
  const targetId = params.id || generateDocId('ay');
  const batch = writeBatch(db);

  if (params.isActive) {
    for (const y of params.existingYears) {
      if (y.id !== targetId && y.isActive) {
        batch.update(doc(db, 'academic_years', y.id), {
          isActive: false,
          updatedAt: serverTimestamp(),
        });
      }
    }
  }

  if (params.id) {
    batch.update(
      doc(db, 'academic_years', targetId),
      stripUndefinedOnly({
        name: params.name.trim().slice(0, 40),
        semester: params.semester,
        isActive: params.isActive,
        startDate: (params.startDate || '').trim().slice(0, 20),
        endDate: (params.endDate || '').trim().slice(0, 20),
        updatedAt: serverTimestamp(),
      })
    );
  } else {
    batch.set(
      doc(db, 'academic_years', targetId),
      cleanUndefined({
        name: params.name.trim().slice(0, 40),
        semester: params.semester,
        isActive: params.isActive,
        startDate: (params.startDate || '').trim().slice(0, 20),
        endDate: (params.endDate || '').trim().slice(0, 20),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  }

  try {
    await batch.commit();
    return targetId;
  } catch (error) {
    handleFirestoreError(
      error,
      params.id ? OperationType.UPDATE : OperationType.CREATE,
      `academic_years/${targetId}`
    );
  }
}

export async function uploadAttachment(params: {
  institutionId: InstitutionId;
  module: 'achievement' | 'transaction';
  fileName: string;
  mimeType: Attachment['mimeType'];
  dataUrl: string;
  uploadedBy: string;
}): Promise<string> {
  const id = generateDocId('att');
  try {
    await setDoc(doc(db, 'attachments', id), {
      institutionId: params.institutionId,
      module: params.module,
      fileName: params.fileName.slice(0, 200),
      mimeType: params.mimeType,
      dataUrl: params.dataUrl,
      uploadedBy: params.uploadedBy,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `attachments/${id}`);
  }
}

export async function fetchAttachment(attachmentId: string): Promise<Attachment | null> {
  try {
    const snap = await getDoc(doc(db, 'attachments', attachmentId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<Attachment, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `attachments/${attachmentId}`);
  }
}

export async function fetchPortalAttachment(attachmentId: string): Promise<Attachment | null> {
  try {
    const snap = await getDoc(doc(db, 'parent_portal_attachments', attachmentId));
    if (!snap.exists()) return null;
    const raw = snap.data() as {
      institutionId: InstitutionId;
      fileName: string;
      mimeType: Attachment['mimeType'];
      dataUrl: string;
      uploadedBy: string;
      createdAt?: unknown;
    };
    return {
      id: snap.id,
      institutionId: raw.institutionId,
      module: 'achievement',
      fileName: raw.fileName,
      mimeType: raw.mimeType,
      dataUrl: raw.dataUrl,
      uploadedBy: raw.uploadedBy,
      createdAt: raw.createdAt,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `parent_portal_attachments/${attachmentId}`);
  }
}

export async function ensurePublicAttachmentCopy(
  attachmentId: string,
  institutionId: InstitutionId,
  uploadedBy: string
): Promise<string | undefined> {
  if (!attachmentId) return undefined;
  const publicId = attachmentId.startsWith('pub_') ? attachmentId : `pub_${attachmentId}`;
  try {
    const existingSnap = await getDoc(doc(db, 'parent_portal_attachments', publicId));
    if (existingSnap.exists()) {
      return publicId;
    }
    const sourceSnap = await getDoc(doc(db, 'attachments', attachmentId));
    if (!sourceSnap.exists()) return undefined;
    const src = sourceSnap.data() as Attachment;
    await setDoc(doc(db, 'parent_portal_attachments', publicId), {
      institutionId: src.institutionId || institutionId,
      fileName: (src.fileName || 'lampiran').slice(0, 200),
      mimeType: src.mimeType,
      dataUrl: src.dataUrl,
      uploadedBy: uploadedBy || src.uploadedBy,
      createdAt: serverTimestamp(),
    });
    return publicId;
  } catch (err) {
    console.warn('Gagal menyalin lampiran prestasi ke portal publik:', err);
    return undefined;
  }
}

export async function computePortalAccessKey(
  studentId: string,
  nis: string,
  mode: PortalVerificationMode
): Promise<string> {
  if (mode === 'open') {
    return studentId;
  }
  const normalized = `${studentId}:${nis.trim().toLowerCase()}`;
  const data = new TextEncoder().encode(normalized);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function fetchPortalDirectory(
  institutionFilter: InstitutionScope = 'all'
): Promise<ParentPortalDirectoryEntry[]> {
  try {
    const q =
      institutionFilter === 'all'
        ? query(collection(db, 'parent_portal_directory'), where('portalEnabled', '==', true))
        : query(
            collection(db, 'parent_portal_directory'),
            where('portalEnabled', '==', true),
            where('institutionId', '==', institutionFilter)
          );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as ParentPortalDirectoryEntry), studentId: d.id }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'parent_portal_directory');
  }
}

export async function fetchPortalProfile(portalKey: string): Promise<ParentPortalProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'parent_portal_profiles', portalKey));
    if (!snap.exists()) return null;
    return snap.data() as ParentPortalProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `parent_portal_profiles/${portalKey}`);
  }
}

function timestampToIso(ts: unknown): string {
  if (!ts) return new Date().toISOString();
  if (typeof ts === 'string') return ts;
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toDate' in ts &&
    typeof (ts as { toDate: () => Date }).toDate === 'function'
  ) {
    return (ts as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export interface SyncStudentPortalParams {
  student: Student;
  institution?: Institution;
  academicYears: AcademicYear[];
  classes: ClassRoom[];
  subjects: Subject[];
  grades: Grade[];
  achievements: Achievement[];
  tahfidzRecords: TahfidzRecord[];
  tahfidzTargets: TahfidzTarget[];
  studentReports: StudentReport[];
  parentAnnouncements: ParentAnnouncement[];
  actorUid?: string;
}

export async function syncStudentPortalProjection(params: SyncStudentPortalParams): Promise<void> {
  const {
    student,
    institution,
    academicYears,
    classes,
    subjects,
    grades,
    achievements,
    tahfidzRecords,
    tahfidzTargets,
    studentReports,
    parentAnnouncements,
    actorUid = 'system',
  } = params;

  const verificationMode: PortalVerificationMode = institution?.portalVerificationMode || 'nis';
  const institutionName = (institution?.name || INSTITUTION_NAME_MAP[student.institutionId])
    .trim()
    .slice(0, 150);
  const cls = classes.find((c) => c.id === student.classId);
  const className = (student.className || cls?.name || '-').trim().slice(0, 60) || '-';
  const fullName = student.fullName.trim().slice(0, 150);
  const activeAy = academicYears.find((y) => y.isActive) || academicYears[0];
  const academicYearName = activeAy
    ? `${activeAy.name} (${activeAy.semester})`.trim().slice(0, 40)
    : undefined;
  const portalEnabled = student.portalEnabled !== false;

  const nisKey = await computePortalAccessKey(student.id, student.nis || '', 'nis');
  const openKey = student.id;
  const activeKey = verificationMode === 'open' ? openKey : nisKey;
  const inactiveKey = verificationMode === 'open' ? nisKey : openKey;

  const publishedGradesRaw = grades.filter(
    (g) => g.studentId === student.id && g.publicationStatus === 'dipublikasikan'
  );
  const publishedAchievementsRaw = achievements.filter(
    (a) => a.studentId === student.id && a.publicationStatus === 'dipublikasikan'
  );
  const publishedReportsRaw = studentReports.filter(
    (r) => r.studentId === student.id && r.status === 'diterbitkan'
  );

  const validEntryYear =
    typeof student.entryYear === 'number' && student.entryYear >= 1990 && student.entryYear <= 2100
      ? student.entryYear
      : undefined;

  // 1. Update directory entry (attach serverTimestamp outside stripUndefinedDeep)
  const directoryPayload = {
    ...stripUndefinedDeep({
      studentId: student.id,
      institutionId: student.institutionId,
      institutionName,
      classId: student.classId,
      className,
      fullName,
      academicYearName,
      entryYear: validEntryYear,
      portalEnabled,
      verificationMode,
      publishedGradesCount: Math.min(publishedGradesRaw.length, 500),
      publishedAchievementsCount: Math.min(publishedAchievementsRaw.length, 500),
      publishedReportsCount: Math.min(publishedReportsRaw.length, 100),
    }),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'parent_portal_directory', student.id), directoryPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `parent_portal_directory/${student.id}`);
  }

  if (!portalEnabled) {
    await Promise.allSettled([
      deleteDoc(doc(db, 'parent_portal_profiles', openKey)),
      deleteDoc(doc(db, 'parent_portal_profiles', nisKey)),
    ]);
    return;
  }

  // 2. Build public-safe grades
  const publishedGrades: ParentPortalGradeItem[] = publishedGradesRaw
    .map((g) => {
      const sub = subjects.find((s) => s.id === g.subjectId);
      return {
        id: g.id,
        academicYearId: g.academicYearId,
        academicYearName: g.academicYearName || activeAy?.name || '2026/2027',
        semester: g.semester,
        subjectId: g.subjectId,
        subjectName: g.subjectName || sub?.name || 'Mata Pelajaran',
        kkm: sub?.kkm ?? 75,
        taskScore: g.taskScore,
        practiceScore: g.practiceScore,
        examScore: g.examScore,
        finalScore: g.finalScore,
        notes: g.notes || undefined,
        learningDescription: g.learningDescription || g.notes || undefined,
        publishedAt: g.publishedAt || undefined,
      };
    })
    .sort((a, b) => {
      const ayCmp = a.academicYearName.localeCompare(b.academicYearName);
      if (ayCmp !== 0) return ayCmp;
      if (a.semester !== b.semester) return a.semester === 'Ganjil' ? -1 : 1;
      return a.subjectName.localeCompare(b.subjectName);
    })
    .slice(0, 100);

  // 3. Build public-safe achievements & copy certificate attachments when published
  const publishedAchievements: ParentPortalAchievementItem[] = [];
  for (const a of [...publishedAchievementsRaw]
    .sort((x, y) => y.eventDate.localeCompare(x.eventDate))
    .slice(0, 50)) {
    let publicAttachmentId: string | undefined;
    if (a.attachmentId) {
      publicAttachmentId = await ensurePublicAttachmentCopy(
        a.attachmentId,
        student.institutionId,
        actorUid
      );
    }
    publishedAchievements.push({
      id: a.id,
      activityName: a.activityName,
      category: a.category,
      level: a.level,
      rank: a.rank,
      eventDate: a.eventDate,
      organizer: a.organizer || undefined,
      notes: a.notes || undefined,
      publicAttachmentId,
      attachmentUrl: a.attachmentUrl || undefined,
      publishedAt: a.publishedAt || undefined,
    });
  }

  // 4. Tahfidz read-only summary
  const tahfidzSum = computeStudentTahfidzSummary(
    student.id,
    student.institutionId,
    student.classId,
    tahfidzRecords,
    tahfidzTargets
  );
  const recentDeposits = tahfidzRecords
    .filter((r) => r.studentId === student.id)
    .sort((a, b) => b.depositDate.localeCompare(a.depositDate))
    .slice(0, 15)
    .map((r) => ({
      id: r.id,
      depositDate: r.depositDate,
      surahName: r.surahName,
      ayahStart: r.ayahStart,
      ayahEnd: r.ayahEnd,
      activityType: r.activityType,
      quality: r.quality,
    }));

  // 5. Issued semester reports
  const publishedReports: ParentPortalReportItem[] = [...publishedReportsRaw]
    .sort((a, b) => (b.issuedAt || '').localeCompare(a.issuedAt || ''))
    .slice(0, 20)
    .map((r) => ({
      id: r.id,
      academicYearId: r.academicYearId,
      academicYearName: r.academicYearName || activeAy?.name || '2026/2027',
      semester: r.semester,
      averageScore: r.averageScore,
      subjectCount: r.subjectCount,
      tahfidzAyat: r.tahfidzAyat ?? tahfidzSum.uniqueAyahs,
      achievementCount: r.achievementCount ?? publishedAchievements.length,
      homeroomNotes: r.homeroomNotes || undefined,
      issuedAt: r.issuedAt || new Date().toISOString().slice(0, 10),
      issuedByName: r.issuedByName || cls?.homeroomTeacherName || institution?.headName || 'Wali Kelas',
    }));

  // 6. Auto-generated parent notifications
  const notifications: ParentPortalNotificationItem[] = [];

  for (const r of publishedReports) {
    notifications.push({
      id: `notif_rep_${r.id}`,
      type: 'rapor',
      title: `Laporan Hasil Belajar ${r.academicYearName} (${r.semester}) Tersedia`,
      message: `Rapor semester ${r.semester} ananda ${student.fullName} telah diterbitkan dengan rata-rata nilai ${r.averageScore}. Orang tua dapat melihat dan mengunduh PDF rapor.`,
      createdAt: r.issuedAt,
      referenceId: r.id,
      semesterLabel: `${r.academicYearName} · ${r.semester}`,
    });
  }

  for (const a of publishedAchievements) {
    notifications.push({
      id: `notif_ach_${a.id}`,
      type: 'prestasi',
      title: `Prestasi Baru Dipublikasikan: ${a.activityName}`,
      message: `Selamat! Ananda ${student.fullName} meraih ${RANK_LABELS[a.rank]} Tingkat ${LEVEL_LABELS[a.level]} pada bidang ${a.category}.`,
      createdAt: a.publishedAt || a.eventDate,
      referenceId: a.id,
    });
  }

  // Group published grades by semester so notification feed stays crisp
  const gradesBySem = new Map<string, ParentPortalGradeItem[]>();
  for (const g of publishedGrades) {
    const key = `${g.academicYearName} · ${g.semester}`;
    const arr = gradesBySem.get(key) || [];
    arr.push(g);
    gradesBySem.set(key, arr);
  }
  for (const [semLabel, list] of gradesBySem.entries()) {
    const latestPublished = list
      .map((item) => item.publishedAt || '')
      .sort()
      .reverse()[0];
    const avg = (list.reduce((sum, x) => sum + x.finalScore, 0) / list.length).toFixed(1);
    notifications.push({
      id: `notif_grd_${semLabel.replace(/\s+/g, '_')}`,
      type: 'nilai',
      title: `Nilai Akademik ${semLabel} Telah Dipublikasikan`,
      message: `Sebanyak ${list.length} mata pelajaran telah divalidasi dan dipublikasikan dengan rata-rata sementara ${avg}.`,
      createdAt: latestPublished || new Date().toISOString().slice(0, 10),
      semesterLabel: semLabel,
    });
  }

  const relevantAnnouncements = parentAnnouncements.filter((ann) => {
    if (ann.institutionId !== student.institutionId) return false;
    if (ann.targetScope === 'institution') return true;
    if (ann.targetScope === 'class') return ann.targetClassId === student.classId;
    if (ann.targetScope === 'student') return ann.targetStudentId === student.id;
    return false;
  });

  for (const ann of relevantAnnouncements) {
    notifications.push({
      id: `notif_ann_${ann.id}`,
      type: 'pengumuman',
      title: ann.title,
      message: `${ann.message} — (${ann.createdByName})`,
      createdAt: timestampToIso(ann.createdAt).slice(0, 10),
      referenceId: ann.id,
    });
  }

  notifications.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const profilePayload = {
    ...stripUndefinedDeep({
      portalKey: activeKey,
      studentId: student.id,
      institutionId: student.institutionId,
      institutionName,
      classId: student.classId,
      className,
      academicYearName,
      fullName,
      gender: student.gender,
      entryYear: validEntryYear,
      status: student.status,
      parentName: student.parentName?.trim().slice(0, 120) || undefined,
      homeroomTeacherName: cls?.homeroomTeacherName?.trim().slice(0, 120) || undefined,
      tahfidzSummary: {
        uniqueAyahs: tahfidzSum.uniqueAyahs,
        completedSurahsCount: tahfidzSum.completedSurahsCount,
        juzEquivalent: tahfidzSum.juzEquivalent,
        targetAyatCount: tahfidzSum.target?.targetAyatCount || 0,
        targetProgressPct: tahfidzSum.targetProgressPct,
        reachedTarget: tahfidzSum.reachedTarget,
        recentDeposits,
      },
      publishedGrades,
      publishedAchievements,
      publishedReports,
      notifications: notifications.slice(0, 50),
    }),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'parent_portal_profiles', activeKey), profilePayload);
    if (inactiveKey !== activeKey) {
      await deleteDoc(doc(db, 'parent_portal_profiles', inactiveKey)).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `parent_portal_profiles/${activeKey}`);
  }
}

export async function deleteStudentPortalProjection(student: Student): Promise<void> {
  const nisKey = await computePortalAccessKey(student.id, student.nis || '', 'nis');
  await Promise.allSettled([
    deleteDoc(doc(db, 'parent_portal_directory', student.id)),
    deleteDoc(doc(db, 'parent_portal_profiles', student.id)),
    deleteDoc(doc(db, 'parent_portal_profiles', nisKey)),
  ]);
}

export async function syncAllInstitutionPortals(params: {
  institutionId?: InstitutionId;
  institutions: Institution[];
  academicYears: AcademicYear[];
  classes: ClassRoom[];
  subjects: Subject[];
  students: Student[];
  grades: Grade[];
  achievements: Achievement[];
  tahfidzRecords: TahfidzRecord[];
  tahfidzTargets: TahfidzTarget[];
  studentReports: StudentReport[];
  parentAnnouncements: ParentAnnouncement[];
  actorUid?: string;
}): Promise<number> {
  const targets = params.students.filter(
    (s) => !params.institutionId || s.institutionId === params.institutionId
  );
  let synced = 0;
  for (const st of targets) {
    const inst = params.institutions.find((i) => i.id === st.institutionId);
    await syncStudentPortalProjection({
      student: st,
      institution: inst,
      academicYears: params.academicYears,
      classes: params.classes,
      subjects: params.subjects,
      grades: params.grades,
      achievements: params.achievements,
      tahfidzRecords: params.tahfidzRecords,
      tahfidzTargets: params.tahfidzTargets,
      studentReports: params.studentReports,
      parentAnnouncements: params.parentAnnouncements,
      actorUid: params.actorUid,
    });
    synced += 1;
  }
  return synced;
}

/**
 * Mencatat pembayaran tagihan siswa secara atomik:
 * 1. Memperbarui tagihan siswa (paidAmount, remainingAmount, status)
 * 2. Membuat record di collection `payments`
 * 3. Membuat transaksi pemasukan otomatis di `financial_transactions` agar tidak terhitung ganda
 */
export async function recordStudentPaymentAtomic(params: {
  bill: StudentBill;
  amount: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  officerName: string;
  notes?: string;
  userId: string;
}): Promise<{ paymentId: string; transactionId: string }> {
  const { bill, amount, paymentDate, paymentMethod, officerName, notes, userId } = params;
  const newPaid = Math.min(bill.billAmount, bill.paidAmount + amount);
  const newRemaining = Math.max(0, bill.billAmount - newPaid);
  const newStatus: StudentBill['status'] =
    newRemaining === 0 ? 'lunas' : newPaid > 0 ? 'sebagian' : 'belum_lunas';

  const paymentId = generateDocId('pay');
  const transactionId = generateDocId('trx');
  const codeSuffix = String(Date.now()).slice(-5);
  const instCode = bill.institutionId.toUpperCase();
  const paymentNumber = `PAY-${instCode}-${paymentDate.replace(/-/g, '')}-${codeSuffix}`;
  const transactionNumber = `TRX-${instCode}-${paymentDate.replace(/-/g, '')}-${codeSuffix}`;

  const batch = writeBatch(db);

  batch.update(doc(db, 'student_bills', bill.id), {
    paidAmount: newPaid,
    remainingAmount: newRemaining,
    status: newStatus,
    updatedAt: serverTimestamp(),
  });

  batch.set(
    doc(db, 'payments', paymentId),
    cleanUndefined({
      paymentNumber,
      institutionId: bill.institutionId,
      billId: bill.id,
      studentId: bill.studentId,
      studentName: bill.studentName,
      nis: bill.nis,
      className: bill.className,
      billTypeName: bill.billTypeName,
      amount,
      paymentDate,
      paymentMethod,
      officerName,
      notes,
      transactionId,
      status: 'sah',
      createdBy: userId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  batch.set(
    doc(db, 'financial_transactions', transactionId),
    cleanUndefined({
      transactionNumber,
      institutionId: bill.institutionId,
      transactionDate: paymentDate,
      type: 'pemasukan',
      categoryName: `Pembayaran ${bill.billTypeName}`,
      description: `Pembayaran ${bill.billTypeName} - ${bill.studentName || bill.studentId} (${bill.period || '-'})`,
      amount,
      paymentMethod,
      officerName,
      status: 'sah',
      relatedPaymentId: paymentId,
      createdBy: userId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  try {
    await batch.commit();
    return { paymentId, transactionId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `payments/${paymentId}`);
  }
}

export async function ensureInstitutionDocExists(institutionId: InstitutionId): Promise<void> {
  const instMeta = INSTITUTION_LIST.find((i) => i.id === institutionId);
  if (!instMeta) return;
  try {
    const instRef = doc(db, 'institutions', institutionId);
    const snap = await getDoc(instRef);
    if (!snap.exists()) {
      await setDoc(instRef, {
        id: instMeta.id,
        code: instMeta.code,
        name: instMeta.name,
        level: instMeta.level,
        headName: '',
        phone: '',
        address: "Kompleks Pendidikan Rumah Qur'an Temi",
        openingBalance: 0,
        gradeWeights: { task: 30, practice: 30, exam: 40 },
        portalVerificationMode: 'nis',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    console.warn(`Gagal memastikan dokumen lembaga ${institutionId}:`, err);
  }
}

export async function inviteOrUpdateUserRole(params: {
  email: string;
  username?: string;
  displayName: string;
  role: RoleType;
  institutionId: InstitutionScope;
  isActive: boolean;
  createdBy: string;
  existingUserUid?: string;
  provisionedUid?: string;
}): Promise<void> {
  const emailNorm = params.email.trim().toLowerCase();
  const usernameNorm = params.username?.trim().toLowerCase();
  const displayNameTrim = params.displayName.trim();
  const effectiveInst: InstitutionScope =
    params.role === 'super_admin' ? 'all' : params.institutionId === 'all' ? 'tkq' : params.institutionId;

  const inviteRef = doc(db, 'user_invites', emailNorm);
  try {
    const existingInviteSnap = await getDoc(inviteRef);
    if (existingInviteSnap.exists()) {
      await updateDoc(
        inviteRef,
        cleanUndefined({
          ...(usernameNorm ? { username: usernameNorm } : {}),
          displayName: displayNameTrim,
          role: params.role,
          institutionId: effectiveInst,
          isActive: params.isActive,
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      await setDoc(
        inviteRef,
        cleanUndefined({
          email: emailNorm,
          ...(usernameNorm ? { username: usernameNorm } : {}),
          displayName: displayNameTrim,
          role: params.role,
          institutionId: effectiveInst,
          isActive: params.isActive,
          createdBy: params.createdBy,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }

    const targetUid = params.provisionedUid || params.existingUserUid;
    if (targetUid) {
      const userRef = doc(db, 'users', targetUid);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        await updateDoc(
          userRef,
          cleanUndefined({
            ...(usernameNorm ? { username: usernameNorm } : {}),
            displayName: displayNameTrim,
            role: params.role,
            institutionId: effectiveInst,
            isActive: params.isActive,
            updatedAt: serverTimestamp(),
          })
        );
      } else {
        await setDoc(
          userRef,
          cleanUndefined({
            uid: targetUid,
            email: emailNorm,
            ...(usernameNorm ? { username: usernameNorm } : {}),
            displayName: displayNameTrim,
            role: params.role,
            institutionId: effectiveInst,
            isActive: params.isActive,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `user_invites/${emailNorm}`);
  }
}

/**
 * Inisialisasi awal dokumen 3 lembaga, tahun ajaran aktif, dan kategori keuangan dasar
 * saat sistem pertama kali dibuka oleh Super Admin.
 */
export async function ensureInitialSystemSetup(
  existingInstIds: string[],
  existingYearsCount: number,
  existingCategoriesCount: number
): Promise<void> {
  const batch = writeBatch(db);
  let hasWrites = false;

  for (const inst of INSTITUTION_LIST) {
    if (!existingInstIds.includes(inst.id)) {
      hasWrites = true;
      batch.set(doc(db, 'institutions', inst.id), {
        id: inst.id,
        code: inst.code,
        name: inst.name,
        level: inst.level,
        headName: '',
        phone: '',
        address: "Kompleks Pendidikan Rumah Qur'an Temi",
        openingBalance: 0,
        gradeWeights: { task: 30, practice: 30, exam: 40 },
        portalVerificationMode: 'nis',
        updatedAt: serverTimestamp(),
      });
    }
  }

  if (existingYearsCount === 0) {
    hasWrites = true;
    batch.set(doc(db, 'academic_years', 'ta_2026_2027_ganjil'), {
      name: '2026/2027',
      semester: 'Ganjil',
      isActive: true,
      startDate: '2026-07-13',
      endDate: '2026-12-19',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  if (existingCategoriesCount === 0) {
    hasWrites = true;
    const defaults: Array<{
      id: string;
      type: 'pemasukan' | 'pengeluaran' | 'tagihan_siswa';
      name: string;
      defaultAmount?: number;
    }> = [
      { id: 'cat_in_spp', type: 'pemasukan', name: 'Pembayaran Pendidikan Siswa' },
      { id: 'cat_in_daftar', type: 'pemasukan', name: 'Pembayaran Pendaftaran Siswa' },
      { id: 'cat_in_donasi', type: 'pemasukan', name: 'Donasi' },
      { id: 'cat_in_infak', type: 'pemasukan', name: 'Infak' },
      { id: 'cat_in_wakaf', type: 'pemasukan', name: 'Wakaf' },
      { id: 'cat_in_bantuan', type: 'pemasukan', name: 'Bantuan' },
      { id: 'cat_in_lain', type: 'pemasukan', name: 'Pemasukan Lainnya' },
      { id: 'cat_out_ops', type: 'pengeluaran', name: 'Belanja Operasional' },
      { id: 'cat_out_perlengkapan', type: 'pengeluaran', name: 'Pembelian Perlengkapan' },
      { id: 'cat_out_gaji', type: 'pengeluaran', name: 'Gaji atau Honor' },
      { id: 'cat_out_sarpras', type: 'pengeluaran', name: 'Pemeliharaan Sarana dan Prasarana' },
      { id: 'cat_out_kegiatan', type: 'pengeluaran', name: 'Kegiatan Pendidikan' },
      { id: 'cat_out_lain', type: 'pengeluaran', name: 'Pengeluaran Lainnya' },
      { id: 'cat_bill_spp', type: 'tagihan_siswa', name: 'SPP Bulanan', defaultAmount: 250000 },
      { id: 'cat_bill_daftar', type: 'tagihan_siswa', name: 'Uang Pendaftaran / Pangkal', defaultAmount: 1500000 },
      { id: 'cat_bill_seragam', type: 'tagihan_siswa', name: 'Seragam & Buku Paket', defaultAmount: 450000 },
    ];
    for (const c of defaults) {
      batch.set(
        doc(db, 'financial_categories', c.id),
        cleanUndefined({
          institutionId: 'all',
          type: c.type,
          name: c.name,
          defaultAmount: c.defaultAmount,
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
  }

  if (hasWrites) {
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'institutions');
    }
  }
}

/**
 * Memuat data contoh (Mode Demo) secara eksplisit oleh Super Admin untuk pengujian atau simulasi awal,
 * termasuk sinkronisasi proyeksi Portal Orang Tua.
 */
export async function loadDemoDataset(userId: string, userName: string): Promise<void> {
  const batch = writeBatch(db);
  const nowIso = new Date().toISOString().slice(0, 10);

  // Ensure second academic year exists for multi-semester trend comparison
  batch.set(doc(db, 'academic_years', 'ta_2025_2026_genap'), {
    name: '2025/2026',
    semester: 'Genap',
    isActive: false,
    startDate: '2026-01-05',
    endDate: '2026-06-20',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 1. Classes
  const demoClasses: ClassRoom[] = [
    { id: 'demo_cls_tkq_a', institutionId: 'tkq', name: 'TKQ Alif', level: 'TKQ A', capacity: 20, homeroomTeacherId: 'demo_tch_1', homeroomTeacherName: 'Ustadzah Fatimah Az-Zahra' },
    { id: 'demo_cls_tkq_b', institutionId: 'tkq', name: 'TKQ Ba', level: 'TKQ B', capacity: 20, homeroomTeacherId: 'demo_tch_1', homeroomTeacherName: 'Ustadzah Fatimah Az-Zahra' },
    { id: 'demo_cls_sdit_1', institutionId: 'sdit', name: 'Kelas 1 Abu Bakar', level: 'Kelas 1', capacity: 28, homeroomTeacherId: 'demo_tch_3', homeroomTeacherName: 'Ibu Siti Rahmawati, S.Pd' },
    { id: 'demo_cls_sdit_4', institutionId: 'sdit', name: 'Kelas 4 Umar', level: 'Kelas 4', capacity: 28, homeroomTeacherId: 'demo_tch_2', homeroomTeacherName: 'Ustadz Ahmad Fauzi, S.Pd.I' },
    { id: 'demo_cls_mdtu_1', institutionId: 'mdtu', name: 'Ula 1 Khadijah', level: 'Ula 1', capacity: 25, homeroomTeacherId: 'demo_tch_4', homeroomTeacherName: 'Ustadz Lukman Hakim, Lc' },
    { id: 'demo_cls_mdtu_2', institutionId: 'mdtu', name: 'Ula 2 Aisyah', level: 'Ula 2', capacity: 25, homeroomTeacherId: 'demo_tch_4', homeroomTeacherName: 'Ustadz Lukman Hakim, Lc' },
  ];
  for (const c of demoClasses) {
    batch.set(doc(db, 'classes', c.id), {
      ...c,
      academicYearId: 'ta_2026_2027_ganjil',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // 2. Teachers
  const demoTeachers = [
    { id: 'demo_tch_1', institutionId: 'tkq', nip: 'T-001', fullName: 'Ustadzah Fatimah Az-Zahra', gender: 'P', phone: '08123456001', specialization: 'Tahfidz', status: 'aktif' },
    { id: 'demo_tch_2', institutionId: 'sdit', nip: 'S-001', fullName: 'Ustadz Ahmad Fauzi, S.Pd.I', gender: 'L', phone: '08123456002', specialization: 'Tahfidz & PAI', status: 'aktif' },
    { id: 'demo_tch_3', institutionId: 'sdit', nip: 'S-002', fullName: 'Ibu Siti Rahmawati, S.Pd', gender: 'P', phone: '08123456003', specialization: 'Matematika & IPA', status: 'aktif' },
    { id: 'demo_tch_4', institutionId: 'mdtu', nip: 'M-001', fullName: 'Ustadz Lukman Hakim, Lc', gender: 'L', phone: '08123456004', specialization: 'Diniyah & Fiqih', status: 'aktif' },
  ];
  for (const t of demoTeachers) {
    batch.set(doc(db, 'teachers', t.id), {
      ...t,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // 3. Subjects
  const demoSubjects: Subject[] = [
    { id: 'demo_sub_tkq_1', institutionId: 'tkq', code: 'TQ-01', name: 'Iqro & Makharijul Huruf', category: 'Tahfidz', kkm: 75 },
    { id: 'demo_sub_tkq_2', institutionId: 'tkq', code: 'TQ-02', name: 'Akhlak & Doa Harian', category: 'Keagamaan', kkm: 75 },
    { id: 'demo_sub_sdit_1', institutionId: 'sdit', code: 'SD-01', name: 'Tahfidz Al-Qur\'an', category: 'Tahfidz', kkm: 78 },
    { id: 'demo_sub_sdit_2', institutionId: 'sdit', code: 'SD-02', name: 'Matematika', category: 'Umum', kkm: 75 },
    { id: 'demo_sub_sdit_3', institutionId: 'sdit', code: 'SD-03', name: 'Bahasa Arab', category: 'Keagamaan', kkm: 75 },
    { id: 'demo_sub_mdtu_1', institutionId: 'mdtu', code: 'MD-01', name: 'Fiqih Ibadah', category: 'Keagamaan', kkm: 75 },
    { id: 'demo_sub_mdtu_2', institutionId: 'mdtu', code: 'MD-02', name: 'Aqidah Akhlak', category: 'Keagamaan', kkm: 75 },
  ];
  for (const s of demoSubjects) {
    batch.set(doc(db, 'subjects', s.id), {
      ...s,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // 4. Students
  const demoStudents: Student[] = [
    { id: 'demo_std_1', institutionId: 'tkq', classId: 'demo_cls_tkq_a', className: 'TKQ Alif', nis: 'TKQ-2601', fullName: 'Aisyah Humaira', gender: 'P', birthPlace: 'Bekasi', birthDate: '2021-03-12', parentName: 'Bpk. Hendra', parentPhone: '08129000111', entryYear: 2026, status: 'aktif', portalEnabled: true },
    { id: 'demo_std_2', institutionId: 'tkq', classId: 'demo_cls_tkq_b', className: 'TKQ Ba', nis: 'TKQ-2602', fullName: 'Zaid Abdillah', gender: 'L', birthPlace: 'Bekasi', birthDate: '2020-07-04', parentName: 'Bpk. Ridwan', parentPhone: '08129000112', entryYear: 2025, status: 'aktif', portalEnabled: true },
    { id: 'demo_std_3', institutionId: 'sdit', classId: 'demo_cls_sdit_1', className: 'Kelas 1 Abu Bakar', nis: 'SD-2601', nisn: '0182345001', fullName: 'Muhammad Al-Fatih', gender: 'L', birthPlace: 'Jakarta', birthDate: '2019-05-19', parentName: 'Bpk. Sulaiman', parentPhone: '08129000113', entryYear: 2026, status: 'aktif', portalEnabled: true },
    { id: 'demo_std_4', institutionId: 'sdit', classId: 'demo_cls_sdit_4', className: 'Kelas 4 Umar', nis: 'SD-2304', nisn: '0162345004', fullName: 'Khadijah Nurul Izzah', gender: 'P', birthPlace: 'Bekasi', birthDate: '2016-11-08', parentName: 'Ibu Maryam', parentPhone: '08129000114', entryYear: 2023, status: 'aktif', portalEnabled: true },
    { id: 'demo_std_5', institutionId: 'mdtu', classId: 'demo_cls_mdtu_1', className: 'Ula 1 Khadijah', nis: 'MD-2601', fullName: 'Salman Al-Farisi', gender: 'L', birthPlace: 'Bogor', birthDate: '2017-01-25', parentName: 'Bpk. Yusuf', parentPhone: '08129000115', entryYear: 2026, status: 'aktif', portalEnabled: true },
    { id: 'demo_std_6', institutionId: 'mdtu', classId: 'demo_cls_mdtu_2', className: 'Ula 2 Aisyah', nis: 'MD-2502', fullName: 'Hafshah Maulida', gender: 'P', birthPlace: 'Bekasi', birthDate: '2015-09-14', parentName: 'Ibu Aminah', parentPhone: '08129000116', entryYear: 2025, status: 'aktif', portalEnabled: true },
  ];
  for (const st of demoStudents) {
    batch.set(doc(db, 'students', st.id), {
      ...st,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // 5. Tahfidz Targets
  const demoTargets: TahfidzTarget[] = [
    { id: 'demo_tgt_tkq', institutionId: 'tkq', classId: 'all', className: 'Semua Kelas', targetName: 'Target Surat Pendek TKQ (15 Surat)', targetJuzCount: 0.5, targetSurahCount: 15, targetAyatCount: 95, description: 'An-Nas sampai Ad-Duha', academicYearId: 'ta_2026_2027_ganjil' },
    { id: 'demo_tgt_sdit', institutionId: 'sdit', classId: 'all', className: 'Semua Kelas', targetName: 'Target Juz 30 (An-Naba - An-Nas)', targetJuzCount: 1, targetSurahCount: 37, targetAyatCount: 564, description: 'Hafalan penuh Juz Amma', academicYearId: 'ta_2026_2027_ganjil' },
    { id: 'demo_tgt_mdtu', institutionId: 'mdtu', classId: 'all', className: 'Semua Kelas', targetName: 'Target Juz 30 & Al-Mulk', targetJuzCount: 1.2, targetSurahCount: 38, targetAyatCount: 594, description: 'Juz Amma dan Surah Al-Mulk', academicYearId: 'ta_2026_2027_ganjil' },
  ];
  for (const tg of demoTargets) {
    batch.set(doc(db, 'tahfidz_targets', tg.id), {
      ...tg,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // 6. Tahfidz Records
  const demoRecords: TahfidzRecord[] = [
    { id: 'demo_rec_1', institutionId: 'tkq', studentId: 'demo_std_1', studentName: 'Aisyah Humaira', classId: 'demo_cls_tkq_a', className: 'TKQ Alif', teacherId: 'demo_tch_1', teacherName: 'Ustadzah Fatimah Az-Zahra', depositDate: '2026-11-05', juz: 30, surahNumber: 114, surahName: 'An-Nas', ayahStart: 1, ayahEnd: 6, ayahCount: 6, activityType: 'ziyadah', quality: 'Mumtaz', achievementStatus: 'tervalidasi', notes: 'Makhraj baik dan lancar', createdBy: userId },
    { id: 'demo_rec_2', institutionId: 'sdit', studentId: 'demo_std_4', studentName: 'Khadijah Nurul Izzah', classId: 'demo_cls_sdit_4', className: 'Kelas 4 Umar', teacherId: 'demo_tch_2', teacherName: 'Ustadz Ahmad Fauzi, S.Pd.I', depositDate: '2026-11-12', juz: 30, surahNumber: 78, surahName: 'An-Naba\'', ayahStart: 1, ayahEnd: 40, ayahCount: 40, activityType: 'tasmi', quality: 'Mumtaz', achievementStatus: 'tervalidasi', notes: 'Lulus tasmi\' sekali duduk', createdBy: userId },
    { id: 'demo_rec_3', institutionId: 'sdit', studentId: 'demo_std_3', studentName: 'Muhammad Al-Fatih', classId: 'demo_cls_sdit_1', className: 'Kelas 1 Abu Bakar', teacherId: 'demo_tch_2', teacherName: 'Ustadz Ahmad Fauzi, S.Pd.I', depositDate: '2026-11-18', juz: 30, surahNumber: 93, surahName: 'Ad-Duha', ayahStart: 1, ayahEnd: 11, ayahCount: 11, activityType: 'ziyadah', quality: 'Jayyid Jiddan', achievementStatus: 'tervalidasi', notes: 'Tajwid mad thabi\'i rapi', createdBy: userId },
    { id: 'demo_rec_4', institutionId: 'mdtu', studentId: 'demo_std_6', studentName: 'Hafshah Maulida', classId: 'demo_cls_mdtu_2', className: 'Ula 2 Aisyah', teacherId: 'demo_tch_4', teacherName: 'Ustadz Lukman Hakim, Lc', depositDate: '2026-11-22', juz: 29, surahNumber: 67, surahName: 'Al-Mulk', ayahStart: 1, ayahEnd: 30, ayahCount: 30, activityType: 'tasmi', quality: 'Mumtaz', achievementStatus: 'tervalidasi', notes: 'Sangat baik', createdBy: userId },
  ];
  for (const rec of demoRecords) {
    batch.set(doc(db, 'tahfidz_records', rec.id), {
      ...rec,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // 7. Achievements (dipublikasikan ke Portal Orang Tua)
  const demoAchievements: Achievement[] = [
    { id: 'demo_ach_1', institutionId: 'sdit', studentId: 'demo_std_4', studentName: 'Khadijah Nurul Izzah', classId: 'demo_cls_sdit_4', className: 'Kelas 4 Umar', activityName: 'MHQ Tingkat Kabupaten Bekasi', category: 'Tahfidz', level: 'kabupaten', rank: 'juara_1', eventDate: '2026-10-18', organizer: 'Kemenag Kab. Bekasi', notes: 'Cabang Juz 30 Putri dengan nilai tajwid tertinggi', publicationStatus: 'dipublikasikan', publishedAt: nowIso, publishedBy: userId, createdBy: userId },
    { id: 'demo_ach_2', institutionId: 'mdtu', studentId: 'demo_std_6', studentName: 'Hafshah Maulida', classId: 'demo_cls_mdtu_2', className: 'Ula 2 Aisyah', activityName: 'Pekan Olahraga & Seni Diniyah', category: 'Seni & Kaligrafi', level: 'kecamatan', rank: 'juara_2', eventDate: '2026-11-08', organizer: 'FKDT Kecamatan', notes: 'Lomba Kaligrafi Kontemporer', publicationStatus: 'dipublikasikan', publishedAt: nowIso, publishedBy: userId, createdBy: userId },
    { id: 'demo_ach_3', institutionId: 'tkq', studentId: 'demo_std_2', studentName: 'Zaid Abdillah', classId: 'demo_cls_tkq_b', className: 'TKQ Ba', activityName: 'Festival Anak Sholeh Temi', category: 'Tahfidz', level: 'internal', rank: 'juara_1', eventDate: '2026-11-15', organizer: "Rumah Qur'an Temi", notes: 'Tartil Surat Pendek', publicationStatus: 'dipublikasikan', publishedAt: nowIso, publishedBy: userId, createdBy: userId },
  ];
  for (const ach of demoAchievements) {
    batch.set(doc(db, 'achievements', ach.id), {
      ...ach,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // 8. Grades (multi-semester + dipublikasikan agar grafik Portal Orang Tua langsung kaya data)
  const demoGrades: Grade[] = [
    { id: 'demo_grd_1', institutionId: 'sdit', studentId: 'demo_std_4', studentName: 'Khadijah Nurul Izzah', classId: 'demo_cls_sdit_4', className: 'Kelas 4 Umar', academicYearId: 'ta_2026_2027_ganjil', academicYearName: '2026/2027', semester: 'Ganjil', subjectId: 'demo_sub_sdit_1', subjectName: 'Tahfidz Al-Qur\'an', taskScore: 95, practiceScore: 96, examScore: 94, finalScore: 94.9, notes: 'Sangat konsisten dalam hafalan', learningDescription: 'Mampu menjaga kelancaran hafalan Juz 30 serta menerapkan hukum mad dan ghunnah dengan sangat baik.', publicationStatus: 'dipublikasikan', publishedAt: nowIso, publishedBy: userId, teacherId: 'demo_tch_2', createdBy: userId },
    { id: 'demo_grd_1b', institutionId: 'sdit', studentId: 'demo_std_4', studentName: 'Khadijah Nurul Izzah', classId: 'demo_cls_sdit_4', className: 'Kelas 4 Umar', academicYearId: 'ta_2026_2027_ganjil', academicYearName: '2026/2027', semester: 'Ganjil', subjectId: 'demo_sub_sdit_2', subjectName: 'Matematika', taskScore: 89, practiceScore: 90, examScore: 92, finalScore: 90.5, notes: 'Aktif berdiskusi di kelas', learningDescription: 'Menguasai operasi pecahan, bangun datar, dan soal cerita penalaran dengan sangat baik.', publicationStatus: 'dipublikasikan', publishedAt: nowIso, publishedBy: userId, teacherId: 'demo_tch_3', createdBy: userId },
    { id: 'demo_grd_1c', institutionId: 'sdit', studentId: 'demo_std_4', studentName: 'Khadijah Nurul Izzah', classId: 'demo_cls_sdit_4', className: 'Kelas 4 Umar', academicYearId: 'ta_2025_2026_genap', academicYearName: '2025/2026', semester: 'Genap', subjectId: 'demo_sub_sdit_1', subjectName: 'Tahfidz Al-Qur\'an', taskScore: 91, practiceScore: 92, examScore: 90, finalScore: 90.9, notes: 'Capaian semester sebelumnya', learningDescription: 'Menuntaskan target hafalan semester genap dengan predikat Mumtaz.', publicationStatus: 'dipublikasikan', publishedAt: '2026-06-18', publishedBy: userId, teacherId: 'demo_tch_2', createdBy: userId },
    { id: 'demo_grd_1d', institutionId: 'sdit', studentId: 'demo_std_4', studentName: 'Khadijah Nurul Izzah', classId: 'demo_cls_sdit_4', className: 'Kelas 4 Umar', academicYearId: 'ta_2025_2026_genap', academicYearName: '2025/2026', semester: 'Genap', subjectId: 'demo_sub_sdit_2', subjectName: 'Matematika', taskScore: 85, practiceScore: 86, examScore: 88, finalScore: 86.5, notes: 'Terus meningkat', learningDescription: 'Teliti dalam pengerjaan soal perkalian dan pembagian bersusun.', publicationStatus: 'dipublikasikan', publishedAt: '2026-06-18', publishedBy: userId, teacherId: 'demo_tch_3', createdBy: userId },
    { id: 'demo_grd_2', institutionId: 'sdit', studentId: 'demo_std_3', studentName: 'Muhammad Al-Fatih', classId: 'demo_cls_sdit_1', className: 'Kelas 1 Abu Bakar', academicYearId: 'ta_2026_2027_ganjil', academicYearName: '2026/2027', semester: 'Ganjil', subjectId: 'demo_sub_sdit_2', subjectName: 'Matematika', taskScore: 86, practiceScore: 88, examScore: 90, finalScore: 88.2, notes: 'Pemahaman berhitung baik', learningDescription: 'Mengenal penjumlahan, pengurangan, dan perbandingan bilangan dengan cepat dan tepat.', publicationStatus: 'dipublikasikan', publishedAt: nowIso, publishedBy: userId, teacherId: 'demo_tch_3', createdBy: userId },
    { id: 'demo_grd_3', institutionId: 'mdtu', studentId: 'demo_std_6', studentName: 'Hafshah Maulida', classId: 'demo_cls_mdtu_2', className: 'Ula 2 Aisyah', academicYearId: 'ta_2026_2027_ganjil', academicYearName: '2026/2027', semester: 'Ganjil', subjectId: 'demo_sub_mdtu_1', subjectName: 'Fiqih Ibadah', taskScore: 90, practiceScore: 92, examScore: 89, finalScore: 90.2, notes: 'Praktik wudhu & shalat sangat tertib', learningDescription: 'Memahami syarat sah wudhu, tata cara shalat berjamaah, dan adab di masjid dengan sangat baik.', publicationStatus: 'dipublikasikan', publishedAt: nowIso, publishedBy: userId, teacherId: 'demo_tch_4', createdBy: userId },
    { id: 'demo_grd_4', institutionId: 'tkq', studentId: 'demo_std_1', studentName: 'Aisyah Humaira', classId: 'demo_cls_tkq_a', className: 'TKQ Alif', academicYearId: 'ta_2026_2027_ganjil', academicYearName: '2026/2027', semester: 'Ganjil', subjectId: 'demo_sub_tkq_1', subjectName: 'Iqro & Makharijul Huruf', taskScore: 88, practiceScore: 90, examScore: 87, finalScore: 88.2, notes: 'Antusias mengikuti kelas', learningDescription: 'Mampu melafalkan huruf hijaiyah berharakat fathah, kasrah, dan dhammah dengan jelas.', publicationStatus: 'dipublikasikan', publishedAt: nowIso, publishedBy: userId, teacherId: 'demo_tch_1', createdBy: userId },
  ];
  for (const g of demoGrades) {
    batch.set(doc(db, 'grades', g.id), {
      ...g,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // 9. Demo Student Reports (diterbitkan ke Portal Orang Tua)
  const demoReports: StudentReport[] = [
    {
      id: 'demo_rep_std4_ganjil',
      institutionId: 'sdit',
      studentId: 'demo_std_4',
      studentName: 'Khadijah Nurul Izzah',
      classId: 'demo_cls_sdit_4',
      className: 'Kelas 4 Umar',
      academicYearId: 'ta_2026_2027_ganjil',
      academicYearName: '2026/2027',
      semester: 'Ganjil',
      status: 'diterbitkan',
      averageScore: 92.7,
      subjectCount: 2,
      tahfidzAyat: 40,
      achievementCount: 1,
      homeroomNotes: 'MasyaAllah, Khadijah menunjukkan kedisiplinan tinggi dalam belajar maupun murajaah hafalan. Pertahankan semangat juang dan akhlak mulia.',
      issuedAt: nowIso,
      issuedByName: 'Ustadz Ahmad Fauzi, S.Pd.I',
      createdBy: userId,
    },
    {
      id: 'demo_rep_std6_ganjil',
      institutionId: 'mdtu',
      studentId: 'demo_std_6',
      studentName: 'Hafshah Maulida',
      classId: 'demo_cls_mdtu_2',
      className: 'Ula 2 Aisyah',
      academicYearId: 'ta_2026_2027_ganjil',
      academicYearName: '2026/2027',
      semester: 'Ganjil',
      status: 'diterbitkan',
      averageScore: 90.2,
      subjectCount: 1,
      tahfidzAyat: 30,
      achievementCount: 1,
      homeroomNotes: 'Hafshah sangat aktif dalam praktik ibadah dan memiliki bakat kaligrafi yang menonjol.',
      issuedAt: nowIso,
      issuedByName: 'Ustadz Lukman Hakim, Lc',
      createdBy: userId,
    },
  ];
  for (const rep of demoReports) {
    batch.set(doc(db, 'student_reports', rep.id), {
      ...rep,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // 10. Demo Parent Announcements
  const demoAnnouncements: ParentAnnouncement[] = [
    {
      id: 'demo_ann_sdit_1',
      institutionId: 'sdit',
      targetScope: 'institution',
      title: 'Pembagian Rapor & Pertemuan Wali Murid Semester Ganjil',
      message: 'Mengundang Bapak/Ibu Wali Murid SDIT H. Maksudi Temi untuk meninjau hasil belajar Semester Ganjil 2026/2027 dan menghadiri sesi konsultasi bersama wali kelas.',
      createdBy: userId,
      createdByName: userName,
    },
    {
      id: 'demo_ann_tkq_1',
      institutionId: 'tkq',
      targetScope: 'institution',
      title: 'Kegiatan Munaqosyah & Tasmi Surat Pendek TKQ',
      message: 'Mohon pendampingan orang tua di rumah untuk murajaah Surat An-Nas s.d. Ad-Duha menjelang kegiatan Tasmi Akhir Semester.',
      createdBy: userId,
      createdByName: userName,
    },
  ];
  for (const ann of demoAnnouncements) {
    batch.set(doc(db, 'parent_announcements', ann.id), {
      ...ann,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // 11. Financial Transactions & Student Bills
  const demoTrx = [
    { id: 'demo_trx_1', transactionNumber: 'TRX-SDIT-202611-001', institutionId: 'sdit', transactionDate: '2026-11-02', type: 'pemasukan', categoryName: 'Donasi', description: '[DEMO] Donasi Pengembangan Perpustakaan SDIT', amount: 8500000, paymentMethod: 'Transfer Bank', officerName: userName, status: 'sah', createdBy: userId },
    { id: 'demo_trx_2', transactionNumber: 'TRX-TKQ-202611-002', transactionDate: '2026-11-05', type: 'pemasukan', categoryName: 'Infak', description: '[DEMO] Infak Operasional TKQ', amount: 3200000, paymentMethod: 'Tunai', officerName: userName, status: 'sah', createdBy: userId },
    { id: 'demo_trx_3', transactionNumber: 'TRX-SDIT-202611-003', transactionDate: '2026-11-10', type: 'pengeluaran', categoryName: 'Gaji atau Honor', description: '[DEMO] Honor Guru & Pembimbing Bulan November', amount: 4800000, paymentMethod: 'Transfer Bank', officerName: userName, status: 'sah', createdBy: userId },
    { id: 'demo_trx_4', transactionNumber: 'TRX-MDTU-202611-004', transactionDate: '2026-11-14', type: 'pemasukan', categoryName: 'Wakaf', description: '[DEMO] Wakaf Mushaf & Meja Belajar MDTU', amount: 4000000, paymentMethod: 'QRIS', officerName: userName, status: 'sah', createdBy: userId },
    { id: 'demo_trx_5', transactionNumber: 'TRX-MDTU-202611-005', transactionDate: '2026-11-20', type: 'pengeluaran', categoryName: 'Pembelian Perlengkapan', description: '[DEMO] Pembelian Mushaf Al-Qur\'an & Papan Tulis', amount: 1750000, paymentMethod: 'Tunai', officerName: userName, status: 'sah', createdBy: userId },
  ];
  for (const tr of demoTrx) {
    batch.set(doc(db, 'financial_transactions', tr.id), {
      ...tr,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const demoBills = [
    { id: 'demo_bill_1', institutionId: 'sdit', studentId: 'demo_std_4', studentName: 'Khadijah Nurul Izzah', nis: 'SD-2304', classId: 'demo_cls_sdit_4', className: 'Kelas 4 Umar', billTypeName: 'SPP Bulanan', period: 'November 2026', billAmount: 350000, paidAmount: 350000, remainingAmount: 0, status: 'lunas', dueDate: '2026-11-10', createdBy: userId },
    { id: 'demo_bill_2', institutionId: 'sdit', studentId: 'demo_std_3', studentName: 'Muhammad Al-Fatih', nis: 'SD-2601', classId: 'demo_cls_sdit_1', className: 'Kelas 1 Abu Bakar', billTypeName: 'SPP Bulanan', period: 'November 2026', billAmount: 350000, paidAmount: 150000, remainingAmount: 200000, status: 'sebagian', dueDate: '2026-11-10', createdBy: userId },
    { id: 'demo_bill_3', institutionId: 'tkq', studentId: 'demo_std_1', studentName: 'Aisyah Humaira', nis: 'TKQ-2601', classId: 'demo_cls_tkq_a', className: 'TKQ Alif', billTypeName: 'SPP Bulanan', period: 'November 2026', billAmount: 150000, paidAmount: 0, remainingAmount: 150000, status: 'belum_lunas', dueDate: '2026-11-10', createdBy: userId },
  ];
  for (const b of demoBills) {
    batch.set(doc(db, 'student_bills', b.id), {
      ...b,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'demo_seed');
  }

  // Sync Parent Portal Projections for all demo students
  try {
    const instSnap = await getDocs(collection(db, 'institutions'));
    const instDocs = instSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Institution));
    const demoAys: AcademicYear[] = [
      { id: 'ta_2026_2027_ganjil', name: '2026/2027', semester: 'Ganjil', isActive: true },
      { id: 'ta_2025_2026_genap', name: '2025/2026', semester: 'Genap', isActive: false },
    ];
    await syncAllInstitutionPortals({
      institutions: instDocs,
      academicYears: demoAys,
      classes: demoClasses,
      subjects: demoSubjects,
      students: demoStudents,
      grades: demoGrades,
      achievements: demoAchievements,
      tahfidzRecords: demoRecords,
      tahfidzTargets: demoTargets,
      studentReports: demoReports,
      parentAnnouncements: demoAnnouncements,
      actorUid: userId,
    });
  } catch (err) {
    console.warn('Sinkronisasi portal demo gagal sebagian:', err);
  }
}
