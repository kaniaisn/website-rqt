import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import { collection, getDocs, getDocsFromServer, onSnapshot, query, where, orderBy, limit } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useAuth } from './AuthContext';
import {
  AcademicYear,
  Achievement,
  ActivityLog,
  ClassRoom,
  FinancialCategory,
  FinancialTransaction,
  Grade,
  Institution,
  InstitutionId,
  InstitutionScope,
  ParentAnnouncement,
  Payment,
  Student,
  StudentBill,
  StudentReport,
  Subject,
  TahfidzRecord,
  TahfidzTarget,
  Teacher,
  UserInvite,
  UserProfile,
} from '../types';
import { ensureInitialSystemSetup } from '../services/firestoreService';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  message?: string;
}

interface DataContextValue {
  loading: boolean;
  institutions: Institution[];
  academicYears: AcademicYear[];
  classes: ClassRoom[];
  teachers: Teacher[];
  students: Student[];
  subjects: Subject[];
  achievements: Achievement[];
  tahfidzTargets: TahfidzTarget[];
  tahfidzRecords: TahfidzRecord[];
  grades: Grade[];
  studentReports: StudentReport[];
  parentAnnouncements: ParentAnnouncement[];
  financialCategories: FinancialCategory[];
  financialTransactions: FinancialTransaction[];
  studentBills: StudentBill[];
  payments: Payment[];
  activityLogs: ActivityLog[];
  users: UserProfile[];
  userInvites: UserInvite[];

  // Global filters
  selectedInstitution: InstitutionScope;
  setSelectedInstitution: (inst: InstitutionScope) => void;
  selectedAcademicYearId: string;
  setSelectedAcademicYearId: (id: string) => void;
  selectedSemester: 'all' | 'Ganjil' | 'Genap';
  setSelectedSemester: (s: 'all' | 'Ganjil' | 'Genap') => void;
  selectedMonth: string; // 'all' or '01'..'12'
  setSelectedMonth: (m: string) => void;
  selectedYear: string; // 'all' or '2026'
  setSelectedYear: (y: string) => void;

  // Helpers
  effectiveInstitutionIds: InstitutionId[];
  canReadFinance: boolean;
  canWriteFinance: boolean;
  canReadAcademic: boolean;
  canWriteTeaching: boolean;
  canManageMaster: boolean;
  isSuperAdmin: boolean;

  toasts: ToastItem[];
  showToast: (type: ToastItem['type'], title: string, message?: string) => void;
  dismissToast: (id: string) => void;
  refreshAcademicYears: () => Promise<void>;
}

function sortAcademicYears(list: AcademicYear[]): AcademicYear[] {
  return [...list].sort((a, b) => {
    const aActive = Boolean(a.isActive);
    const bActive = Boolean(b.isActive);
    if (aActive !== bActive) return aActive ? -1 : 1;
    const nameCmp = String(b.name || '').localeCompare(String(a.name || ''));
    if (nameCmp !== 0) return nameCmp;
    if (a.semester !== b.semester) return a.semester === 'Genap' ? -1 : 1;
    return 0;
  });
}

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const { userProfile, authLoading } = useAuth();

  const [loading, setLoading] = useState(true);
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [tahfidzTargets, setTahfidzTargets] = useState<TahfidzTarget[]>([]);
  const [tahfidzRecords, setTahfidzRecords] = useState<TahfidzRecord[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [studentReports, setStudentReports] = useState<StudentReport[]>([]);
  const [parentAnnouncements, setParentAnnouncements] = useState<ParentAnnouncement[]>([]);
  const [financialCategories, setFinancialCategories] = useState<FinancialCategory[]>([]);
  const [financialTransactions, setFinancialTransactions] = useState<FinancialTransaction[]>([]);
  const [studentBills, setStudentBills] = useState<StudentBill[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [userInvites, setUserInvites] = useState<UserInvite[]>([]);

  const [selectedInstitution, setSelectedInstitutionState] = useState<InstitutionScope>('all');
  const [selectedAcademicYearId, setSelectedAcademicYearId] = useState<string>('all');
  const [selectedSemester, setSelectedSemester] = useState<'all' | 'Ganjil' | 'Genap'>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [selectedYear, setSelectedYear] = useState<string>(String(new Date().getFullYear()));
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback((type: ToastItem['type'], title: string, message?: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, title, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const isSuperAdmin = userProfile?.role === 'super_admin';
  const canReadFinance = Boolean(
    userProfile && ['super_admin', 'kepala_lembaga', 'bendahara', 'admin_lembaga'].includes(userProfile.role)
  );
  const canWriteFinance = Boolean(
    userProfile && ['super_admin', 'bendahara'].includes(userProfile.role)
  );
  const canReadAcademic = Boolean(
    userProfile && ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru'].includes(userProfile.role)
  );
  const canWriteTeaching = Boolean(
    userProfile && ['super_admin', 'admin_lembaga', 'guru'].includes(userProfile.role)
  );
  const canManageMaster = Boolean(
    userProfile && ['super_admin', 'admin_lembaga'].includes(userProfile.role)
  );

  // Lock institution filter for non-super-admin
  useEffect(() => {
    if (!userProfile) return;
    if (userProfile.role !== 'super_admin' && userProfile.institutionId !== 'all') {
      setSelectedInstitutionState(userProfile.institutionId);
    } else {
      setSelectedInstitutionState('all');
    }
  }, [userProfile]);

  const setSelectedInstitution = useCallback(
    (inst: InstitutionScope) => {
      if (userProfile && userProfile.role !== 'super_admin') {
        setSelectedInstitutionState(userProfile.institutionId);
        return;
      }
      setSelectedInstitutionState(inst);
    },
    [userProfile]
  );

  const effectiveInstitutionIds = useMemo<InstitutionId[]>(() => {
    if (selectedInstitution === 'all') return ['tkq', 'sdit', 'mdtu'];
    return [selectedInstitution];
  }, [selectedInstitution]);

  useEffect(() => {
    if (authLoading || !userProfile || !userProfile.isActive) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubs: Array<() => void> = [];
    const role = userProfile.role;
    const inst = userProfile.institutionId;
    const isSA = role === 'super_admin';

    const scopedQuery = (colName: string) =>
      isSA
        ? query(collection(db, colName))
        : query(collection(db, colName), where('institutionId', '==', inst));

    // 1. Institutions
    const instQ = isSA
      ? query(collection(db, 'institutions'))
      : query(collection(db, 'institutions'), where('id', '==', inst));

    let initChecked = false;
    let instLoaded = false;
    let latestInstIds: string[] = [];
    let latestYearsLen = -1;
    let latestCatsLen = -1;

    const tryAutoInit = () => {
      if (!isSA || initChecked) return;
      if (instLoaded && latestYearsLen >= 0 && latestCatsLen >= 0) {
        if (latestInstIds.length < 3 || latestYearsLen === 0 || latestCatsLen === 0) {
          initChecked = true;
          ensureInitialSystemSetup(latestInstIds, latestYearsLen, latestCatsLen).catch((err) => {
            console.error(err);
            initChecked = false;
          });
        } else {
          initChecked = true;
        }
      }
    };

    unsubs.push(
      onSnapshot(
        instQ,
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Institution));
          setInstitutions(list);
          latestInstIds = list.map((i) => i.id);
          instLoaded = true;
          tryAutoInit();
          setLoading(false);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'institutions')
      )
    );

    // 2. Academic Years (active first, then newest name descending, then Genap -> Ganjil)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'academic_years')),
        (snap) => {
          const list = sortAcademicYears(
            snap.docs.map((d) => ({ id: d.id, ...d.data() } as AcademicYear))
          );
          setAcademicYears(list);
          latestYearsLen = list.length;
          tryAutoInit();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'academic_years')
      )
    );

    // 3. Classes & Students (readable by all active staff roles)
    unsubs.push(
      onSnapshot(
        scopedQuery('classes'),
        (snap) => setClasses(snap.docs.map((d) => ({ id: d.id, ...d.data() } as ClassRoom))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'classes')
      )
    );

    unsubs.push(
      onSnapshot(
        scopedQuery('students'),
        (snap) => setStudents(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Student))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'students')
      )
    );

    // 4. Academic, Tahfidz, Achievements (NOT readable by bendahara)
    if (['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru'].includes(role)) {
      unsubs.push(
        onSnapshot(
          scopedQuery('teachers'),
          (snap) => setTeachers(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Teacher))),
          (err) => handleFirestoreError(err, OperationType.LIST, 'teachers')
        )
      );
      unsubs.push(
        onSnapshot(
          scopedQuery('subjects'),
          (snap) => setSubjects(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Subject))),
          (err) => handleFirestoreError(err, OperationType.LIST, 'subjects')
        )
      );
      unsubs.push(
        onSnapshot(
          scopedQuery('achievements'),
          (snap) => setAchievements(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Achievement))),
          (err) => handleFirestoreError(err, OperationType.LIST, 'achievements')
        )
      );
      unsubs.push(
        onSnapshot(
          scopedQuery('tahfidz_targets'),
          (snap) => setTahfidzTargets(snap.docs.map((d) => ({ id: d.id, ...d.data() } as TahfidzTarget))),
          (err) => handleFirestoreError(err, OperationType.LIST, 'tahfidz_targets')
        )
      );
      unsubs.push(
        onSnapshot(
          scopedQuery('tahfidz_records'),
          (snap) => setTahfidzRecords(snap.docs.map((d) => ({ id: d.id, ...d.data() } as TahfidzRecord))),
          (err) => handleFirestoreError(err, OperationType.LIST, 'tahfidz_records')
        )
      );
      unsubs.push(
        onSnapshot(
          scopedQuery('grades'),
          (snap) => setGrades(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Grade))),
          (err) => handleFirestoreError(err, OperationType.LIST, 'grades')
        )
      );
      unsubs.push(
        onSnapshot(
          scopedQuery('student_reports'),
          (snap) =>
            setStudentReports(snap.docs.map((d) => ({ id: d.id, ...d.data() } as StudentReport))),
          (err) => handleFirestoreError(err, OperationType.LIST, 'student_reports')
        )
      );
      unsubs.push(
        onSnapshot(
          scopedQuery('parent_announcements'),
          (snap) =>
            setParentAnnouncements(
              snap.docs.map((d) => ({ id: d.id, ...d.data() } as ParentAnnouncement))
            ),
          (err) => handleFirestoreError(err, OperationType.LIST, 'parent_announcements')
        )
      );
    } else {
      setTeachers([]);
      setSubjects([]);
      setAchievements([]);
      setTahfidzTargets([]);
      setTahfidzRecords([]);
      setGrades([]);
      setStudentReports([]);
      setParentAnnouncements([]);
    }

    // 5. Finance Collections (NEVER readable by guru)
    if (['super_admin', 'kepala_lembaga', 'bendahara', 'admin_lembaga'].includes(role)) {
      const catQ = isSA
        ? query(collection(db, 'financial_categories'))
        : query(collection(db, 'financial_categories'), where('institutionId', 'in', ['all', inst]));

      unsubs.push(
        onSnapshot(
          catQ,
          (snap) => {
            const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as FinancialCategory));
            setFinancialCategories(list);
            latestCatsLen = list.length;
            tryAutoInit();
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'financial_categories')
        )
      );
      unsubs.push(
        onSnapshot(
          scopedQuery('financial_transactions'),
          (snap) =>
            setFinancialTransactions(
              snap.docs.map((d) => ({ id: d.id, ...d.data() } as FinancialTransaction))
            ),
          (err) => handleFirestoreError(err, OperationType.LIST, 'financial_transactions')
        )
      );
      unsubs.push(
        onSnapshot(
          scopedQuery('student_bills'),
          (snap) => setStudentBills(snap.docs.map((d) => ({ id: d.id, ...d.data() } as StudentBill))),
          (err) => handleFirestoreError(err, OperationType.LIST, 'student_bills')
        )
      );
      unsubs.push(
        onSnapshot(
          scopedQuery('payments'),
          (snap) => setPayments(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Payment))),
          (err) => handleFirestoreError(err, OperationType.LIST, 'payments')
        )
      );
    } else {
      latestCatsLen = 0;
      setFinancialCategories([]);
      setFinancialTransactions([]);
      setStudentBills([]);
      setPayments([]);
    }

    // 6. Activity Logs (super_admin, admin_lembaga, kepala_lembaga)
    if (['super_admin', 'admin_lembaga', 'kepala_lembaga'].includes(role)) {
      const logsQ = isSA
        ? query(collection(db, 'activity_logs'), orderBy('createdAt', 'desc'), limit(200))
        : query(collection(db, 'activity_logs'), where('institutionId', '==', inst), limit(200));
      unsubs.push(
        onSnapshot(
          logsQ,
          (snap) => {
            const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as ActivityLog));
            list.sort((a, b) => {
              const ta = (a.createdAt as { toMillis?: () => number })?.toMillis?.() || 0;
              const tb = (b.createdAt as { toMillis?: () => number })?.toMillis?.() || 0;
              return tb - ta;
            });
            setActivityLogs(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'activity_logs')
        )
      );
    } else {
      setActivityLogs([]);
    }

    // 7. Users & Invites (super_admin only)
    if (isSA) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'users')),
          (snap) => setUsers(snap.docs.map((d) => ({ uid: d.id, ...d.data() } as UserProfile))),
          (err) => handleFirestoreError(err, OperationType.LIST, 'users')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'user_invites')),
          (snap) => setUserInvites(snap.docs.map((d) => d.data() as UserInvite)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'user_invites')
        )
      );
    } else {
      setUsers([]);
      setUserInvites([]);
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authLoading, userProfile]);

  const refreshAcademicYears = useCallback(async () => {
    if (!userProfile || !userProfile.isActive) return;
    const colRef = query(collection(db, 'academic_years'));
    try {
      const snap = await getDocsFromServer(colRef);
      setAcademicYears(
        sortAcademicYears(snap.docs.map((d) => ({ id: d.id, ...d.data() } as AcademicYear)))
      );
    } catch {
      try {
        const snap = await getDocs(colRef);
        setAcademicYears(
          sortAcademicYears(snap.docs.map((d) => ({ id: d.id, ...d.data() } as AcademicYear)))
        );
      } catch (err) {
        console.warn('Gagal menyegarkan daftar tahun ajaran:', err);
      }
    }
  }, [userProfile]);

  return (
    <DataContext.Provider
      value={{
        loading,
        institutions,
        academicYears,
        classes,
        teachers,
        students,
        subjects,
        achievements,
        tahfidzTargets,
        tahfidzRecords,
        grades,
        studentReports,
        parentAnnouncements,
        financialCategories,
        financialTransactions,
        studentBills,
        payments,
        activityLogs,
        users,
        userInvites,
        selectedInstitution,
        setSelectedInstitution,
        selectedAcademicYearId,
        setSelectedAcademicYearId,
        selectedSemester,
        setSelectedSemester,
        selectedMonth,
        setSelectedMonth,
        selectedYear,
        setSelectedYear,
        effectiveInstitutionIds,
        canReadFinance,
        canWriteFinance,
        canReadAcademic,
        canWriteTeaching,
        canManageMaster,
        isSuperAdmin,
        toasts,
        showToast,
        dismissToast,
        refreshAcademicYears,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData harus digunakan di dalam DataProvider');
  return ctx;
}
