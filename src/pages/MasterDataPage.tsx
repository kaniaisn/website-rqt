import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Search,
  Upload,
  Download,
  Pencil,
  Trash2,
  X,
  FileSpreadsheet,
} from 'lucide-react';
import { useData } from '../contexts/DataContext';
import { useAuth } from '../contexts/AuthContext';
import {
  AcademicYear,
  ClassRoom,
  INSTITUTION_LIST,
  INSTITUTION_NAME_MAP,
  InstitutionId,
  Student,
  Subject,
  Teacher,
} from '../types';
import {
  createDocument,
  deleteDocument,
  deleteStudentPortalProjection,
  ensureInstitutionDocExists,
  generateDocId,
  recordActivityLog,
  saveAcademicYearAtomically,
  syncAllInstitutionPortals,
  syncStudentPortalProjection,
  updateDocument,
} from '../services/firestoreService';
import { formatFirestoreErrorMessage } from '../firebase';
import {
  downloadStudentImportTemplate,
  exportToCsv,
  exportToExcel,
  ImportedStudentRow,
  parseStudentsSpreadsheet,
} from '../utils/exportUtils';
import { ConfirmModal } from '../components/ConfirmModal';
import { DataTablePagination } from '../components/DataTablePagination';

export type MasterTab = 'siswa' | 'guru' | 'kelas' | 'mapel' | 'tahun';

export function MasterDataPage({ tab }: { tab: MasterTab }) {
  const { userProfile } = useAuth();
  const {
    institutions,
    students,
    teachers,
    classes,
    subjects,
    academicYears,
    grades,
    achievements,
    tahfidzRecords,
    tahfidzTargets,
    studentReports,
    parentAnnouncements,
    selectedInstitution,
    isSuperAdmin,
    canManageMaster,
    showToast,
    refreshAcademicYears,
  } = useData();

  const [search, setSearch] = useState('');
  const [filterClassId, setFilterClassId] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    setPage(1);
  }, [tab]);

  const [deleteTarget, setDeleteTarget] = useState<{
    col: string;
    id: string;
    label: string;
    inst: InstitutionId | 'all';
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const defaultInstId: InstitutionId =
    userProfile && userProfile.role !== 'super_admin' && userProfile.institutionId !== 'all'
      ? userProfile.institutionId
      : selectedInstitution === 'all'
      ? 'sdit'
      : selectedInstitution;

  // Student Modal
  const [studentModal, setStudentModal] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [studentForm, setStudentForm] = useState({
    institutionId: defaultInstId,
    classId: '',
    nis: '',
    nisn: '',
    fullName: '',
    gender: 'L' as 'L' | 'P',
    birthPlace: '',
    birthDate: '',
    address: '',
    parentName: '',
    parentPhone: '',
    entryYear: new Date().getFullYear(),
    status: 'aktif' as Student['status'],
    portalEnabled: true,
  });

  // Teacher Modal
  const [teacherModal, setTeacherModal] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<Teacher | null>(null);
  const [teacherForm, setTeacherForm] = useState({
    institutionId: defaultInstId,
    nip: '',
    fullName: '',
    gender: 'L' as 'L' | 'P',
    phone: '',
    email: '',
    specialization: 'Umum',
    status: 'aktif' as 'aktif' | 'nonaktif',
  });

  // Class Modal
  const [classModal, setClassModal] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassRoom | null>(null);
  const [classForm, setClassForm] = useState({
    institutionId: (selectedInstitution === 'all' ? 'sdit' : selectedInstitution) as InstitutionId,
    name: '',
    level: '',
    homeroomTeacherId: '',
    academicYearId: '',
    capacity: 28,
  });

  // Subject Modal
  const [subjectModal, setSubjectModal] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [subjectForm, setSubjectForm] = useState({
    institutionId: (selectedInstitution === 'all' ? 'sdit' : selectedInstitution) as InstitutionId,
    code: '',
    name: '',
    category: 'Umum' as Subject['category'],
    kkm: 75,
  });

  // Academic Year Modal
  const [yearModal, setYearModal] = useState(false);
  const [editingYear, setEditingYear] = useState<AcademicYear | null>(null);
  const [yearForm, setYearForm] = useState({
    name: '2026/2027',
    semester: 'Ganjil' as 'Ganjil' | 'Genap',
    isActive: true,
    startDate: '',
    endDate: '',
  });

  const [saving, setSaving] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  // Import Excel/CSV Modal
  const [importModal, setImportModal] = useState(false);
  const [importInstId, setImportInstId] = useState<InstitutionId>(defaultInstId);
  const [importFallbackClassId, setImportFallbackClassId] = useState('');
  const [importSkipDuplicates, setImportSkipDuplicates] = useState(true);
  const [importFileName, setImportFileName] = useState('');
  const [importRows, setImportRows] = useState<ImportedStudentRow[]>([]);
  const [importSkippedInvalid, setImportSkippedInvalid] = useState(0);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{ done: number; total: number } | null>(null);

  const matchInst = (instId: string) =>
    selectedInstitution === 'all' || instId === selectedInstitution;

  // Filtered Lists
  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => {
        if (!matchInst(s.institutionId)) return false;
        if (filterClassId !== 'all' && s.classId !== filterClassId) return false;
        if (filterStatus !== 'all' && s.status !== filterStatus) return false;
        if (q && !s.fullName.toLowerCase().includes(q) && !s.nis.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [students, selectedInstitution, filterClassId, filterStatus, search]);

  const filteredTeachers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teachers
      .filter(
        (t) =>
          matchInst(t.institutionId) &&
          (!q || t.fullName.toLowerCase().includes(q) || (t.nip || '').toLowerCase().includes(q))
      )
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [teachers, selectedInstitution, search]);

  const filteredClasses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return classes
      .filter((c) => matchInst(c.institutionId) && (!q || c.name.toLowerCase().includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [classes, selectedInstitution, search]);

  const filteredSubjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subjects
      .filter((s) => matchInst(s.institutionId) && (!q || s.name.toLowerCase().includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [subjects, selectedInstitution, search]);

  const activeRows =
    tab === 'siswa'
      ? filteredStudents
      : tab === 'guru'
      ? filteredTeachers
      : tab === 'kelas'
      ? filteredClasses
      : tab === 'mapel'
      ? filteredSubjects
      : academicYears;

  const paginatedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return activeRows.slice(start, start + pageSize);
  }, [activeRows, page]);

  // Handlers
  const openNewStudent = () => {
    const defInst: InstitutionId =
      selectedInstitution === 'all' ? 'sdit' : selectedInstitution;
    const firstClass = classes.find((c) => c.institutionId === defInst);
    setEditingStudent(null);
    setStudentForm({
      institutionId: defInst,
      classId: firstClass?.id || '',
      nis: '',
      nisn: '',
      fullName: '',
      gender: 'L',
      birthPlace: '',
      birthDate: '',
      address: '',
      parentName: '',
      parentPhone: '',
      entryYear: new Date().getFullYear(),
      status: 'aktif',
      portalEnabled: true,
    });
    setStudentModal(true);
  };

  const openEditStudent = (s: Student) => {
    setEditingStudent(s);
    setStudentForm({
      institutionId: s.institutionId,
      classId: s.classId,
      nis: s.nis,
      nisn: s.nisn || '',
      fullName: s.fullName,
      gender: s.gender,
      birthPlace: s.birthPlace || '',
      birthDate: s.birthDate || '',
      address: s.address || '',
      parentName: s.parentName || '',
      parentPhone: s.parentPhone || '',
      entryYear: s.entryYear || new Date().getFullYear(),
      status: s.status,
      portalEnabled: s.portalEnabled !== false,
    });
    setStudentModal(true);
  };

  const saveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    if (!studentForm.classId) {
      showToast('error', 'Kelas Wajib Dipilih', 'Buat kelas terlebih dahulu pada menu Data Kelas.');
      return;
    }
    const fullNameTrim = studentForm.fullName.trim();
    const nisTrim = studentForm.nis.trim();
    if (fullNameTrim.length < 2) {
      showToast('error', 'Nama Siswa Minimal 2 Karakter');
      return;
    }
    if (!nisTrim) {
      showToast('error', 'NIS Wajib Diisi');
      return;
    }
    setSaving(true);
    try {
      const cls = classes.find((c) => c.id === studentForm.classId);
      const parsedEntryYear = Number(studentForm.entryYear);
      const validEntryYear =
        Number.isFinite(parsedEntryYear) && parsedEntryYear >= 1990 && parsedEntryYear <= 2100
          ? parsedEntryYear
          : undefined;
      const payload = {
        institutionId: studentForm.institutionId,
        classId: studentForm.classId,
        className: (cls?.name || '').slice(0, 60),
        nis: nisTrim.slice(0, 40),
        nisn: studentForm.nisn.trim().slice(0, 40),
        fullName: fullNameTrim.slice(0, 150),
        gender: studentForm.gender,
        birthPlace: studentForm.birthPlace.trim().slice(0, 80),
        birthDate: studentForm.birthDate.trim().slice(0, 20),
        address: studentForm.address.trim().slice(0, 300),
        parentName: studentForm.parentName.trim().slice(0, 120),
        parentPhone: studentForm.parentPhone.trim().slice(0, 30),
        entryYear: validEntryYear,
        status: studentForm.status,
        portalEnabled: studentForm.portalEnabled,
      };
      const instDoc = institutions.find((i) => i.id === payload.institutionId);
      if (editingStudent) {
        const { institutionId: _inst, ...updatable } = payload;
        await updateDocument('students', editingStudent.id, updatable);
        const updatedStudent: Student = { ...editingStudent, ...updatable };
        await recordActivityLog({
          institutionId: editingStudent.institutionId,
          userId: userProfile.uid,
          userName: userProfile.displayName,
          userRole: userProfile.role,
          action: 'UPDATE',
          module: 'Data Siswa',
          targetId: editingStudent.id,
          description: `Memperbarui data siswa ${payload.fullName} (${payload.nis})`,
        });
        try {
          await syncStudentPortalProjection({
            student: updatedStudent,
            institution: instDoc,
            academicYears,
            classes,
            subjects,
            grades,
            achievements,
            tahfidzRecords,
            tahfidzTargets,
            studentReports,
            parentAnnouncements,
            actorUid: userProfile.uid,
          });
          showToast('success', 'Data Siswa Diperbarui', payload.fullName);
        } catch (syncErr) {
          console.warn('Sinkronisasi Portal Orang Tua tertunda:', syncErr);
          showToast(
            'info',
            'Data Siswa Diperbarui, Portal Tertunda',
            formatFirestoreErrorMessage(syncErr)
          );
        }
      } else {
        if (isSuperAdmin) {
          await ensureInstitutionDocExists(payload.institutionId);
        }
        const id = generateDocId('std');
        await createDocument('students', id, payload);
        const newStudent: Student = { id, ...payload };
        await recordActivityLog({
          institutionId: payload.institutionId,
          userId: userProfile.uid,
          userName: userProfile.displayName,
          userRole: userProfile.role,
          action: 'CREATE',
          module: 'Data Siswa',
          targetId: id,
          description: `Menambahkan siswa baru ${payload.fullName} (${payload.nis})`,
        });
        try {
          await syncStudentPortalProjection({
            student: newStudent,
            institution: instDoc,
            academicYears,
            classes,
            subjects,
            grades,
            achievements,
            tahfidzRecords,
            tahfidzTargets,
            studentReports,
            parentAnnouncements,
            actorUid: userProfile.uid,
          });
          showToast('success', 'Siswa Berhasil Ditambahkan', payload.fullName);
        } catch (syncErr) {
          console.warn('Sinkronisasi Portal Orang Tua tertunda:', syncErr);
          showToast(
            'info',
            'Siswa Tersimpan, Portal Tertunda',
            formatFirestoreErrorMessage(syncErr)
          );
        }
      }
      setStudentModal(false);
    } catch (err) {
      showToast('error', 'Gagal Menyimpan Siswa', formatFirestoreErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openImportModal = () => {
    const targetInst: InstitutionId = defaultInstId;
    const instClasses = classes.filter((c) => c.institutionId === targetInst);
    setImportInstId(targetInst);
    setImportFallbackClassId(instClasses[0]?.id || '');
    setImportFileName('');
    setImportRows([]);
    setImportSkippedInvalid(0);
    setImportProgress(null);
    setImportSkipDuplicates(true);
    setImportModal(true);
  };

  const matchClassForImport = (
    instId: InstitutionId,
    rawClassName?: string,
    fallbackId?: string
  ): ClassRoom | undefined => {
    const instClasses = classes.filter((c) => c.institutionId === instId);
    if (instClasses.length === 0) return undefined;
    if (rawClassName) {
      const q = rawClassName.trim().toLowerCase();
      const exact = instClasses.find((c) => c.name.trim().toLowerCase() === q);
      if (exact) return exact;
      const stripPrefix = (s: string) => s.replace(/^kelas\s+/i, '').replace(/\s+/g, '').toLowerCase();
      const normalizedMatch = instClasses.find((c) => stripPrefix(c.name) === stripPrefix(q));
      if (normalizedMatch) return normalizedMatch;
    }
    return instClasses.find((c) => c.id === fallbackId) || instClasses[0];
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseStudentsSpreadsheet(file);
      setImportFileName(file.name);
      setImportRows(parsed.rows);
      setImportSkippedInvalid(parsed.skippedRows);
      if (parsed.rows.length === 0) {
        showToast(
          'error',
          'Data Tidak Ditemukan',
          'Pastikan berkas memiliki kolom "Nama Lengkap" (minimal 2 huruf) pada baris header.'
        );
      }
    } catch (err) {
      setImportFileName('');
      setImportRows([]);
      setImportSkippedInvalid(0);
      showToast(
        'error',
        'Gagal Membaca Berkas',
        formatFirestoreErrorMessage(err, 'Pastikan berkas berformat .xlsx, .xls, atau .csv yang valid.')
      );
    } finally {
      e.target.value = '';
    }
  };

  const executeImportStudents = async () => {
    if (!userProfile || importRows.length === 0) return;

    const ensuredInsts = new Set<InstitutionId>();
    const existingNisSet = new Set(
      students.map((s) => `${s.institutionId}::${s.nis.trim().toLowerCase()}`)
    );

    setImporting(true);
    setImportProgress({ done: 0, total: importRows.length });

    let successCount = 0;
    let duplicateCount = 0;
    let failedCount = 0;
    let portalWarnCount = 0;
    let firstErrorMsg = '';
    const touchedInsts = new Set<InstitutionId>();

    try {
      for (let i = 0; i < importRows.length; i++) {
        const row = importRows[i];
        setImportProgress({ done: i + 1, total: importRows.length });

        const targetInst: InstitutionId =
          isSuperAdmin && row.institutionHint ? row.institutionHint : importInstId;

        const instClasses = classes.filter((c) => c.institutionId === targetInst);
        if (instClasses.length === 0) {
          failedCount += 1;
          if (!firstErrorMsg) {
            firstErrorMsg = `Belum ada kelas pada lembaga ${INSTITUTION_NAME_MAP[targetInst]}.`;
          }
          continue;
        }

        const nisClean = row.nis.trim().slice(0, 40);
        const nisKey = `${targetInst}::${nisClean.toLowerCase()}`;
        if (importSkipDuplicates && existingNisSet.has(nisKey)) {
          duplicateCount += 1;
          continue;
        }

        const matchedClass = matchClassForImport(
          targetInst,
          row.className,
          targetInst === importInstId ? importFallbackClassId : undefined
        );
        if (!matchedClass) {
          failedCount += 1;
          continue;
        }

        if (isSuperAdmin && !ensuredInsts.has(targetInst)) {
          await ensureInstitutionDocExists(targetInst);
          ensuredInsts.add(targetInst);
        }

        const id = generateDocId('std');
        const newStudentPayload = {
          institutionId: targetInst,
          classId: matchedClass.id,
          className: matchedClass.name.slice(0, 60),
          nis: nisClean,
          nisn: row.nisn ? row.nisn.slice(0, 40) : '',
          fullName: row.fullName.trim().slice(0, 150),
          gender: row.gender,
          birthPlace: row.birthPlace ? row.birthPlace.slice(0, 80) : '',
          birthDate: row.birthDate ? row.birthDate.slice(0, 20) : '',
          address: row.address ? row.address.slice(0, 300) : '',
          parentName: row.parentName ? row.parentName.slice(0, 120) : '',
          parentPhone: row.parentPhone ? row.parentPhone.slice(0, 30) : '',
          entryYear:
            row.entryYear && row.entryYear >= 1990 && row.entryYear <= 2100
              ? row.entryYear
              : new Date().getFullYear(),
          status: row.status || 'aktif',
          portalEnabled: true,
        };

        try {
          await createDocument('students', id, newStudentPayload);
          existingNisSet.add(nisKey);
          touchedInsts.add(targetInst);
          successCount += 1;

          const instDoc = institutions.find((inst) => inst.id === targetInst);
          try {
            await syncStudentPortalProjection({
              student: { id, ...newStudentPayload },
              institution: instDoc,
              academicYears,
              classes,
              subjects,
              grades,
              achievements,
              tahfidzRecords,
              tahfidzTargets,
              studentReports,
              parentAnnouncements,
              actorUid: userProfile.uid,
            });
          } catch (syncErr) {
            portalWarnCount += 1;
            console.warn('Sinkronisasi Portal Orang Tua tertunda saat impor:', syncErr);
          }
        } catch (rowErr) {
          failedCount += 1;
          if (!firstErrorMsg) {
            firstErrorMsg = formatFirestoreErrorMessage(rowErr);
          }
        }
      }

      if (successCount > 0) {
        const logInst = touchedInsts.size === 1 ? Array.from(touchedInsts)[0] : importInstId;
        await recordActivityLog({
          institutionId: logInst,
          userId: userProfile.uid,
          userName: userProfile.displayName,
          userRole: userProfile.role,
          action: 'IMPORT',
          module: 'Data Siswa',
          description: `Mengimpor ${successCount} siswa dari berkas ${importFileName || 'spreadsheet'}`,
        });
      }

      if (successCount > 0 && failedCount === 0) {
        const extraNotes: string[] = [];
        if (duplicateCount > 0) extraNotes.push(`${duplicateCount} duplikat NIS dilewati`);
        if (portalWarnCount > 0) extraNotes.push(`${portalWarnCount} portal menunggu sinkronisasi`);
        showToast(
          'success',
          `Impor Berhasil (${successCount} Siswa)`,
          extraNotes.length > 0
            ? extraNotes.join(' · ')
            : `Data berhasil disimpan ke ${INSTITUTION_NAME_MAP[importInstId]}.`
        );
        setImportModal(false);
      } else if (successCount > 0 && failedCount > 0) {
        showToast(
          'info',
          `Impor Sebagian (${successCount} Berhasil, ${failedCount} Gagal)`,
          firstErrorMsg || 'Sebagian baris gagal disimpan.'
        );
        setImportModal(false);
      } else if (duplicateCount > 0 && failedCount === 0) {
        showToast(
          'info',
          'Semua Data Sudah Terdaftar',
          `${duplicateCount} baris dilewati karena NIS sudah ada di sistem.`
        );
      } else {
        showToast(
          'error',
          'Impor Gagal',
          firstErrorMsg || 'Tidak ada data siswa yang berhasil disimpan.'
        );
      }
    } finally {
      setImporting(false);
      setImportProgress(null);
    }
  };

  const handleExportStudents = (format: 'excel' | 'csv') => {
    const rows = filteredStudents.map((s) => ({
      NIS: s.nis,
      NISN: s.nisn || '-',
      'Nama Lengkap': s.fullName,
      'Jenis Kelamin': s.gender === 'L' ? 'Laki-laki' : 'Perempuan',
      Lembaga: INSTITUTION_NAME_MAP[s.institutionId],
      Kelas: s.className || '-',
      'Tempat Lahir': s.birthPlace || '-',
      'Tanggal Lahir': s.birthDate || '-',
      'Nama Orang Tua': s.parentName || '-',
      'Telepon Orang Tua': s.parentPhone || '-',
      'Tahun Masuk': s.entryYear || '-',
      Status: s.status,
    }));
    const fileName = `Data_Siswa_RQT_${new Date().toISOString().slice(0, 10)}`;
    if (format === 'excel') exportToExcel(rows, fileName, 'Data Siswa');
    else exportToCsv(rows, fileName);
    showToast('info', 'Ekspor Selesai', `Berkas ${fileName} berhasil diunduh.`);
  };

  const saveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    const fullNameTrim = teacherForm.fullName.trim();
    if (fullNameTrim.length < 2) {
      showToast('error', 'Nama Guru Minimal 2 Karakter', 'Masukkan nama lengkap ustadz/ustadzah.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        institutionId: teacherForm.institutionId || defaultInstId,
        nip: teacherForm.nip.trim().slice(0, 40),
        fullName: fullNameTrim.slice(0, 120),
        gender: teacherForm.gender,
        phone: teacherForm.phone.trim().slice(0, 30),
        email: teacherForm.email.trim().slice(0, 150),
        specialization: teacherForm.specialization.trim().slice(0, 80),
        status: teacherForm.status,
      };
      if (editingTeacher) {
        const { institutionId: _inst, ...updatable } = payload;
        await updateDocument('teachers', editingTeacher.id, updatable);
        await recordActivityLog({
          institutionId: editingTeacher.institutionId,
          userId: userProfile.uid,
          userName: userProfile.displayName,
          userRole: userProfile.role,
          action: 'UPDATE',
          module: 'Data Guru',
          targetId: editingTeacher.id,
          description: `Memperbarui data guru ${payload.fullName}`,
        });
        showToast('success', 'Data Guru Diperbarui', payload.fullName);
      } else {
        if (isSuperAdmin) {
          await ensureInstitutionDocExists(payload.institutionId);
        }
        const id = generateDocId('tch');
        await createDocument('teachers', id, payload);
        await recordActivityLog({
          institutionId: payload.institutionId,
          userId: userProfile.uid,
          userName: userProfile.displayName,
          userRole: userProfile.role,
          action: 'CREATE',
          module: 'Data Guru',
          targetId: id,
          description: `Menambahkan guru ${payload.fullName}`,
        });
        showToast('success', 'Guru Ditambahkan', payload.fullName);
      }
      setTeacherModal(false);
    } catch (err) {
      showToast('error', 'Gagal Menyimpan Guru', formatFirestoreErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const saveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    const nameTrim = classForm.name.trim();
    if (!nameTrim) {
      showToast('error', 'Nama Kelas Wajib Diisi');
      return;
    }
    setSaving(true);
    try {
      const hr = teachers.find((t) => t.id === classForm.homeroomTeacherId);
      const capNum = Number(classForm.capacity);
      const validCap = Number.isFinite(capNum) && capNum >= 1 && capNum <= 200 ? capNum : 28;
      const payload = {
        institutionId: classForm.institutionId || defaultInstId,
        name: nameTrim.slice(0, 60),
        level: classForm.level.trim().slice(0, 40),
        homeroomTeacherId: classForm.homeroomTeacherId,
        homeroomTeacherName: (hr?.fullName || '').slice(0, 120),
        academicYearId: classForm.academicYearId,
        capacity: validCap,
      };
      if (editingClass) {
        const { institutionId: _inst, ...updatable } = payload;
        await updateDocument('classes', editingClass.id, updatable);
        showToast('success', 'Data Kelas Diperbarui', payload.name);
      } else {
        if (isSuperAdmin) {
          await ensureInstitutionDocExists(payload.institutionId);
        }
        const id = generateDocId('cls');
        await createDocument('classes', id, payload);
        await recordActivityLog({
          institutionId: payload.institutionId,
          userId: userProfile.uid,
          userName: userProfile.displayName,
          userRole: userProfile.role,
          action: 'CREATE',
          module: 'Data Kelas',
          targetId: id,
          description: `Menambahkan kelas ${payload.name}`,
        });
        showToast('success', 'Kelas Ditambahkan', payload.name);
      }
      setClassModal(false);
    } catch (err) {
      showToast('error', 'Gagal Menyimpan Kelas', formatFirestoreErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const saveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    const nameTrim = subjectForm.name.trim();
    if (nameTrim.length < 2) {
      showToast('error', 'Nama Mata Pelajaran Minimal 2 Karakter');
      return;
    }
    setSaving(true);
    try {
      const kkmNum = Number(subjectForm.kkm);
      const validKkm = Number.isFinite(kkmNum) && kkmNum >= 0 && kkmNum <= 100 ? kkmNum : 75;
      const payload = {
        institutionId: subjectForm.institutionId || defaultInstId,
        code: subjectForm.code.trim().slice(0, 30),
        name: nameTrim.slice(0, 120),
        category: subjectForm.category,
        kkm: validKkm,
      };
      if (editingSubject) {
        const { institutionId: _inst, ...updatable } = payload;
        await updateDocument('subjects', editingSubject.id, updatable);
        showToast('success', 'Mata Pelajaran Diperbarui', payload.name);
      } else {
        if (isSuperAdmin) {
          await ensureInstitutionDocExists(payload.institutionId);
        }
        const id = generateDocId('sub');
        await createDocument('subjects', id, payload);
        showToast('success', 'Mata Pelajaran Ditambahkan', payload.name);
      }
      setSubjectModal(false);
    } catch (err) {
      showToast('error', 'Gagal Menyimpan Mata Pelajaran', formatFirestoreErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const syncPortalsForAcademicYears = async (nextYears: AcademicYear[]) => {
    if (!userProfile || students.length === 0) return;
    try {
      await syncAllInstitutionPortals({
        institutions,
        academicYears: nextYears,
        classes,
        subjects,
        students,
        grades,
        achievements,
        tahfidzRecords,
        tahfidzTargets,
        studentReports,
        parentAnnouncements,
        actorUid: userProfile.uid,
      });
    } catch (syncErr) {
      console.warn('Sinkronisasi Portal Orang Tua setelah ubah tahun ajaran tertunda:', syncErr);
    }
  };

  const saveAcademicYear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    if (!isSuperAdmin) {
      showToast('error', 'Akses Dibatasi', 'Hanya Super Admin yang dapat mengelola Tahun Ajaran.');
      return;
    }
    const cleanName = yearForm.name.trim().slice(0, 40);
    if (cleanName.length < 4) {
      showToast('error', 'Tahun Ajaran Minimal 4 Karakter', 'Contoh: 2026/2027');
      return;
    }
    const duplicate = academicYears.find(
      (ay) =>
        ay.id !== editingYear?.id &&
        ay.name.trim().toLowerCase() === cleanName.toLowerCase() &&
        ay.semester === yearForm.semester
    );
    if (duplicate) {
      showToast(
        'error',
        'Tahun Ajaran Sudah Ada',
        `${cleanName} (${yearForm.semester}) sudah terdaftar. Gunakan tombol Edit atau Aktifkan pada baris tersebut.`
      );
      return;
    }
    setSaving(true);
    try {
      const savedId = await saveAcademicYearAtomically({
        id: editingYear?.id,
        name: cleanName,
        semester: yearForm.semester,
        isActive: yearForm.isActive,
        startDate: yearForm.startDate,
        endDate: yearForm.endDate,
        existingYears: academicYears,
      });
      await refreshAcademicYears();
      setPage(1);
      const updatedAy: AcademicYear = {
        id: savedId,
        name: cleanName,
        semester: yearForm.semester,
        isActive: yearForm.isActive,
        startDate: yearForm.startDate.trim(),
        endDate: yearForm.endDate.trim(),
      };
      const baseYears = academicYears.map((y) =>
        yearForm.isActive && y.id !== savedId ? { ...y, isActive: false } : y
      );
      const nextYears = editingYear
        ? baseYears.map((y) => (y.id === savedId ? updatedAy : y))
        : [updatedAy, ...baseYears];
      await syncPortalsForAcademicYears(nextYears);
      await recordActivityLog({
        institutionId: 'all',
        userId: userProfile.uid,
        userName: userProfile.displayName,
        userRole: userProfile.role,
        action: editingYear ? 'UPDATE' : 'CREATE',
        module: 'Tahun Ajaran',
        targetId: savedId,
        description: `${editingYear ? 'Memperbarui' : 'Menambahkan'} Tahun Ajaran ${cleanName} (${yearForm.semester})`,
      });
      showToast(
        'success',
        editingYear ? 'Tahun Ajaran Diperbarui' : 'Tahun Ajaran Ditambahkan',
        `${cleanName} (${yearForm.semester})`
      );
      setYearModal(false);
    } catch (err) {
      showToast('error', 'Gagal Menyimpan Tahun Ajaran', formatFirestoreErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const activateAcademicYear = async (ay: AcademicYear) => {
    if (!userProfile || !isSuperAdmin || ay.isActive) return;
    try {
      await saveAcademicYearAtomically({
        id: ay.id,
        name: ay.name,
        semester: ay.semester,
        isActive: true,
        startDate: ay.startDate || '',
        endDate: ay.endDate || '',
        existingYears: academicYears,
      });
      await refreshAcademicYears();
      setPage(1);
      const nextYears = academicYears.map((y) => ({ ...y, isActive: y.id === ay.id }));
      await syncPortalsForAcademicYears(nextYears);
      await recordActivityLog({
        institutionId: 'all',
        userId: userProfile.uid,
        userName: userProfile.displayName,
        userRole: userProfile.role,
        action: 'UPDATE',
        module: 'Tahun Ajaran',
        targetId: ay.id,
        description: `Mengaktifkan Tahun Ajaran ${ay.name} (${ay.semester})`,
      });
      showToast('success', 'Tahun Ajaran Diaktifkan', `${ay.name} (${ay.semester}) kini aktif.`);
    } catch (err) {
      showToast('error', 'Gagal Mengaktifkan Tahun Ajaran', formatFirestoreErrorMessage(err));
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !userProfile) return;
    setDeleting(true);
    try {
      const removedStudent =
        deleteTarget.col === 'students'
          ? students.find((s) => s.id === deleteTarget.id)
          : undefined;
      await deleteDocument(deleteTarget.col, deleteTarget.id);
      if (removedStudent) {
        await deleteStudentPortalProjection(removedStudent);
      }
      if (deleteTarget.col === 'academic_years') {
        await refreshAcademicYears();
        const remainingYears = academicYears.filter((y) => y.id !== deleteTarget.id);
        await syncPortalsForAcademicYears(remainingYears);
      }
      await recordActivityLog({
        institutionId: deleteTarget.inst,
        userId: userProfile.uid,
        userName: userProfile.displayName,
        userRole: userProfile.role,
        action: 'DELETE',
        module: `Data Master (${deleteTarget.col})`,
        targetId: deleteTarget.id,
        description: `Menghapus data ${deleteTarget.label}`,
      });
      showToast('success', 'Data Dihapus', deleteTarget.label);
      setDeleteTarget(null);
    } catch (err) {
      showToast('error', 'Gagal Menghapus Data', formatFirestoreErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const titles: Record<MasterTab, { title: string; desc: string }> = {
    siswa: { title: 'Manajemen Data Siswa', desc: 'Kelola data induk siswa, kelas, status, serta impor/ekspor CSV & Excel.' },
    guru: { title: 'Manajemen Data Guru & Pendidik', desc: 'Daftar ustadz/ustadzah dan tenaga kependidikan aktif per lembaga.' },
    kelas: { title: 'Manajemen Data Kelas', desc: 'Pengaturan rombongan belajar dan wali kelas di tiap lembaga.' },
    mapel: { title: 'Data Mata Pelajaran', desc: 'Daftar mata pelajaran umum, keagamaan, tahfidz, dan nilai KKM.' },
    tahun: { title: 'Tahun Ajaran & Semester', desc: 'Pengaturan periode tahun ajaran aktif di Yayasan Rumah Qur\'an Temi.' },
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 font-display">{titles[tab].title}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{titles[tab].desc}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {tab === 'siswa' && (
            <>
              {canManageMaster && (
                <button
                  type="button"
                  onClick={openImportModal}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5 text-teal-700" />
                  Impor CSV / Excel
                </button>
              )}
              <button
                type="button"
                onClick={() => handleExportStudents('excel')}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700" />
                Ekspor Excel
              </button>
              <button
                type="button"
                onClick={() => handleExportStudents('csv')}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-slate-600" />
                CSV
              </button>
              {canManageMaster && (
                <button
                  type="button"
                  onClick={openNewStudent}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Tambah Siswa
                </button>
              )}
            </>
          )}

          {tab === 'guru' && canManageMaster && (
            <button
              type="button"
              onClick={() => {
                setEditingTeacher(null);
                setTeacherForm({
                  institutionId: defaultInstId,
                  nip: '',
                  fullName: '',
                  gender: 'L',
                  phone: '',
                  email: '',
                  specialization: 'Umum',
                  status: 'aktif',
                });
                setTeacherModal(true);
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Tambah Guru
            </button>
          )}

          {tab === 'kelas' && canManageMaster && (
            <button
              type="button"
              onClick={() => {
                setEditingClass(null);
                setClassForm({
                  institutionId: defaultInstId,
                  name: '',
                  level: '',
                  homeroomTeacherId: '',
                  academicYearId: academicYears.find((y) => y.isActive)?.id || '',
                  capacity: 28,
                });
                setClassModal(true);
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Tambah Kelas
            </button>
          )}

          {tab === 'mapel' && canManageMaster && (
            <button
              type="button"
              onClick={() => {
                setEditingSubject(null);
                setSubjectForm({
                  institutionId: defaultInstId,
                  code: '',
                  name: '',
                  category: 'Umum',
                  kkm: 75,
                });
                setSubjectModal(true);
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Tambah Mata Pelajaran
            </button>
          )}

          {tab === 'tahun' && isSuperAdmin && (
            <button
              type="button"
              onClick={() => {
                setEditingYear(null);
                const y = new Date().getFullYear();
                const hasGanjil = academicYears.some(
                  (ay) => ay.name === `${y}/${y + 1}` && ay.semester === 'Ganjil'
                );
                const hasGenap = academicYears.some(
                  (ay) => ay.name === `${y}/${y + 1}` && ay.semester === 'Genap'
                );
                const nextName = hasGanjil && hasGenap ? `${y + 1}/${y + 2}` : `${y}/${y + 1}`;
                const nextSem: 'Ganjil' | 'Genap' =
                  hasGanjil && !hasGenap ? 'Genap' : 'Ganjil';
                setYearForm({ name: nextName, semester: nextSem, isActive: true, startDate: '', endDate: '' });
                setYearModal(true);
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Tambah Tahun Ajaran
            </button>
          )}
        </div>
      </div>

      {tab === 'tahun' && !isSuperAdmin && (
        <div className="bg-amber-50/80 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-900">
          Pengelolaan (tambah/ubah/aktifkan) Tahun Ajaran bersifat terpusat untuk seluruh lembaga dan hanya dapat dilakukan oleh akun <strong>Super Admin</strong>.
        </div>
      )}

      {/* Filter & Search Row */}
      {tab !== 'tahun' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={
                tab === 'siswa'
                  ? 'Cari berdasarkan Nama Lengkap atau NIS...'
                  : 'Cari nama atau kode...'
              }
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>

          {tab === 'siswa' && (
            <>
              <select
                value={filterClassId}
                onChange={(e) => {
                  setFilterClassId(e.target.value);
                  setPage(1);
                }}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700"
              >
                <option value="all">Semua Kelas</option>
                {filteredClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.institutionId.toUpperCase()})
                  </option>
                ))}
              </select>

              <select
                value={filterStatus}
                onChange={(e) => {
                  setFilterStatus(e.target.value);
                  setPage(1);
                }}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700"
              >
                <option value="all">Semua Status</option>
                <option value="aktif">Aktif</option>
                <option value="lulus">Lulus</option>
                <option value="pindah">Pindah</option>
                <option value="nonaktif">Nonaktif</option>
              </select>
            </>
          )}
        </div>
      )}

      {/* Main Data Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          {tab === 'siswa' && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">NIS / NISN</th>
                  <th className="py-3 px-4">Nama Lengkap</th>
                  <th className="py-3 px-4">L/P</th>
                  <th className="py-3 px-4">Lembaga &amp; Kelas</th>
                  <th className="py-3 px-4">Orang Tua / Wali</th>
                  <th className="py-3 px-4">Status</th>
                  {canManageMaster && <th className="py-3 px-4 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(paginatedRows as Student[]).length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                      Belum ada data siswa yang sesuai filter. Klik &ldquo;Tambah Siswa&rdquo; atau &ldquo;Impor CSV / Excel&rdquo;.
                    </td>
                  </tr>
                ) : (
                  (paginatedRows as Student[]).map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono-tabular text-xs text-slate-700">
                        <span className="font-semibold text-slate-900">{s.nis}</span>
                        {s.nisn && <span className="block text-slate-400">NISN {s.nisn}</span>}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900">
                        {s.fullName}
                        {s.birthPlace && (
                          <span className="block text-xs text-slate-500 font-normal">
                            {s.birthPlace}, {s.birthDate || '-'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{s.gender}</td>
                      <td className="py-3 px-4 text-xs text-slate-700">
                        <span className="font-semibold text-teal-800">{s.institutionId.toUpperCase()}</span>
                        <span className="mx-1 text-slate-300">·</span>
                        <span>{s.className || '-'}</span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {s.parentName || '-'}
                        {s.parentPhone && (
                          <span className="block font-mono-tabular text-slate-400">{s.parentPhone}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium">
                        <span
                          className={
                            s.status === 'aktif'
                              ? 'text-teal-700'
                              : s.status === 'lulus'
                              ? 'text-[#C8922B]'
                              : 'text-slate-500'
                          }
                        >
                          {s.status.charAt(0).toUpperCase() + s.status.slice(1)}
                        </span>
                        <span className="block text-[11px] font-normal text-slate-400">
                          {s.portalEnabled !== false ? 'Portal Aktif' : 'Portal Nonaktif'}
                        </span>
                      </td>
                      {canManageMaster && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditStudent(s)}
                            className="p-1.5 rounded-md text-slate-500 hover:text-teal-700 hover:bg-teal-50 cursor-pointer"
                            title="Edit Siswa"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                col: 'students',
                                id: s.id,
                                label: s.fullName,
                                inst: s.institutionId,
                              })
                            }
                            className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer ml-1"
                            title="Hapus Siswa"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'guru' && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">NIP / Kode</th>
                  <th className="py-3 px-4">Nama Lengkap</th>
                  <th className="py-3 px-4">Lembaga</th>
                  <th className="py-3 px-4">Bidang / Spesialisasi</th>
                  <th className="py-3 px-4">Kontak</th>
                  <th className="py-3 px-4">Status</th>
                  {canManageMaster && <th className="py-3 px-4 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(paginatedRows as Teacher[]).length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                      Belum ada data guru pada lembaga ini.
                    </td>
                  </tr>
                ) : (
                  (paginatedRows as Teacher[]).map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono-tabular text-xs text-slate-700">{t.nip || '-'}</td>
                      <td className="py-3 px-4 font-medium text-slate-900">{t.fullName}</td>
                      <td className="py-3 px-4 text-xs font-semibold text-teal-800">{t.institutionId.toUpperCase()}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{t.specialization || '-'}</td>
                      <td className="py-3 px-4 text-xs text-slate-600 font-mono-tabular">
                        {t.phone || '-'}
                        {t.email && <span className="block text-slate-400 font-sans">{t.email}</span>}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium">
                        <span className={t.status === 'aktif' ? 'text-teal-700' : 'text-slate-400'}>
                          {t.status === 'aktif' ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      {canManageMaster && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTeacher(t);
                              setTeacherForm({
                                institutionId: t.institutionId,
                                nip: t.nip || '',
                                fullName: t.fullName,
                                gender: t.gender,
                                phone: t.phone || '',
                                email: t.email || '',
                                specialization: t.specialization || 'Umum',
                                status: t.status,
                              });
                              setTeacherModal(true);
                            }}
                            className="p-1.5 rounded-md text-slate-500 hover:text-teal-700 hover:bg-teal-50 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({ col: 'teachers', id: t.id, label: t.fullName, inst: t.institutionId })
                            }
                            className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer ml-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'kelas' && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Nama Kelas</th>
                  <th className="py-3 px-4">Lembaga</th>
                  <th className="py-3 px-4">Tingkat</th>
                  <th className="py-3 px-4">Wali Kelas</th>
                  <th className="py-3 px-4 text-right">Siswa / Kapasitas</th>
                  {canManageMaster && <th className="py-3 px-4 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(paginatedRows as ClassRoom[]).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                      Belum ada data kelas. Tambahkan kelas terlebih dahulu.
                    </td>
                  </tr>
                ) : (
                  (paginatedRows as ClassRoom[]).map((c) => {
                    const count = students.filter((s) => s.classId === c.id && s.status === 'aktif').length;
                    return (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-semibold text-slate-900">{c.name}</td>
                        <td className="py-3 px-4 text-xs font-semibold text-teal-800">{c.institutionId.toUpperCase()}</td>
                        <td className="py-3 px-4 text-xs text-slate-600">{c.level || '-'}</td>
                        <td className="py-3 px-4 text-xs text-slate-700">{c.homeroomTeacherName || '-'}</td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-xs text-slate-700">
                          {count} / {c.capacity || 28}
                        </td>
                        {canManageMaster && (
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingClass(c);
                                setClassForm({
                                  institutionId: c.institutionId,
                                  name: c.name,
                                  level: c.level || '',
                                  homeroomTeacherId: c.homeroomTeacherId || '',
                                  academicYearId: c.academicYearId || '',
                                  capacity: c.capacity || 28,
                                });
                                setClassModal(true);
                              }}
                              className="p-1.5 rounded-md text-slate-500 hover:text-teal-700 hover:bg-teal-50 cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({ col: 'classes', id: c.id, label: c.name, inst: c.institutionId })
                              }
                              className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer ml-1"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {tab === 'mapel' && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Kode</th>
                  <th className="py-3 px-4">Nama Mata Pelajaran</th>
                  <th className="py-3 px-4">Lembaga</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4 text-right">KKM</th>
                  {canManageMaster && <th className="py-3 px-4 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(paginatedRows as Subject[]).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                      Belum ada mata pelajaran terdaftar.
                    </td>
                  </tr>
                ) : (
                  (paginatedRows as Subject[]).map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono-tabular text-xs text-slate-600">{sub.code || '-'}</td>
                      <td className="py-3 px-4 font-medium text-slate-900">{sub.name}</td>
                      <td className="py-3 px-4 text-xs font-semibold text-teal-800">{sub.institutionId.toUpperCase()}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{sub.category}</td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-slate-900">{sub.kkm}</td>
                      {canManageMaster && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSubject(sub);
                              setSubjectForm({
                                institutionId: sub.institutionId,
                                code: sub.code || '',
                                name: sub.name,
                                category: sub.category,
                                kkm: sub.kkm,
                              });
                              setSubjectModal(true);
                            }}
                            className="p-1.5 rounded-md text-slate-500 hover:text-teal-700 hover:bg-teal-50 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({ col: 'subjects', id: sub.id, label: sub.name, inst: sub.institutionId })
                            }
                            className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer ml-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'tahun' && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Tahun Ajaran</th>
                  <th className="py-3 px-4">Semester</th>
                  <th className="py-3 px-4">Periode</th>
                  <th className="py-3 px-4">Status</th>
                  {isSuperAdmin && <th className="py-3 px-4 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(paginatedRows as AcademicYear[]).length === 0 ? (
                  <tr>
                    <td colSpan={isSuperAdmin ? 5 : 4} className="py-10 text-center text-sm text-slate-500">
                      Belum ada tahun ajaran terdaftar.
                    </td>
                  </tr>
                ) : (
                  (paginatedRows as AcademicYear[]).map((ay) => (
                    <tr key={ay.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-semibold text-slate-900 font-mono-tabular">{ay.name}</td>
                      <td className="py-3 px-4 text-slate-700">{ay.semester}</td>
                      <td className="py-3 px-4 text-xs text-slate-500 font-mono-tabular">
                        {ay.startDate || '-'} s/d {ay.endDate || '-'}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        <span className={ay.isActive ? 'text-teal-700' : 'text-slate-400'}>
                          {ay.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      {isSuperAdmin && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {!ay.isActive && (
                            <button
                              type="button"
                              onClick={() => activateAcademicYear(ay)}
                              className="px-2.5 py-1 rounded-md border border-teal-700 text-teal-700 text-xs font-semibold hover:bg-teal-50 cursor-pointer mr-1.5"
                            >
                              Aktifkan
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingYear(ay);
                              setYearForm({
                                name: ay.name,
                                semester: ay.semester,
                                isActive: ay.isActive,
                                startDate: ay.startDate || '',
                                endDate: ay.endDate || '',
                              });
                              setYearModal(true);
                            }}
                            className="p-1.5 rounded-md text-slate-500 hover:text-teal-700 hover:bg-teal-50 cursor-pointer"
                            title="Edit Tahun Ajaran"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                col: 'academic_years',
                                id: ay.id,
                                label: `${ay.name} (${ay.semester})`,
                                inst: 'all',
                              })
                            }
                            className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer ml-1"
                            title="Hapus Tahun Ajaran"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>

        <DataTablePagination
          totalItems={activeRows.length}
          pageSize={pageSize}
          currentPage={page}
          onPageChange={setPage}
        />
      </div>

      {/* Student Form Modal */}
      {studentModal && (
        <ModalShell
          title={editingStudent ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
          onClose={() => setStudentModal(false)}
        >
          <form onSubmit={saveStudent} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Lembaga *</label>
                <select
                  disabled={Boolean(editingStudent) || !isSuperAdmin}
                  value={studentForm.institutionId}
                  onChange={(e) => {
                    const inst = e.target.value as InstitutionId;
                    const cls = classes.find((c) => c.institutionId === inst);
                    setStudentForm({ ...studentForm, institutionId: inst, classId: cls?.id || '' });
                  }}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm disabled:bg-slate-100"
                >
                  {INSTITUTION_LIST.map((i) => (
                    <option key={i.id} value={i.id}>{i.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kelas *</label>
                <select
                  required
                  value={studentForm.classId}
                  onChange={(e) => setStudentForm({ ...studentForm, classId: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="">-- Pilih Kelas --</option>
                  {classes
                    .filter((c) => c.institutionId === studentForm.institutionId)
                    .map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">NIS *</label>
                <input
                  required
                  value={studentForm.nis}
                  onChange={(e) => setStudentForm({ ...studentForm, nis: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">NISN (Opsional)</label>
                <input
                  value={studentForm.nisn}
                  onChange={(e) => setStudentForm({ ...studentForm, nisn: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap *</label>
                <input
                  required
                  value={studentForm.fullName}
                  onChange={(e) => setStudentForm({ ...studentForm, fullName: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Jenis Kelamin *</label>
                <select
                  value={studentForm.gender}
                  onChange={(e) => setStudentForm({ ...studentForm, gender: e.target.value as 'L' | 'P' })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="L">Laki-laki</option>
                  <option value="P">Perempuan</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Status Siswa *</label>
                <select
                  value={studentForm.status}
                  onChange={(e) => setStudentForm({ ...studentForm, status: e.target.value as Student['status'] })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="aktif">Aktif</option>
                  <option value="lulus">Lulus</option>
                  <option value="pindah">Pindah</option>
                  <option value="nonaktif">Nonaktif</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tempat Lahir</label>
                <input
                  value={studentForm.birthPlace}
                  onChange={(e) => setStudentForm({ ...studentForm, birthPlace: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Lahir</label>
                <input
                  type="date"
                  value={studentForm.birthDate}
                  onChange={(e) => setStudentForm({ ...studentForm, birthDate: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Orang Tua / Wali</label>
                <input
                  value={studentForm.parentName}
                  onChange={(e) => setStudentForm({ ...studentForm, parentName: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">No. Telepon Orang Tua</label>
                <input
                  value={studentForm.parentPhone}
                  onChange={(e) => setStudentForm({ ...studentForm, parentPhone: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tahun Masuk</label>
                <input
                  type="number"
                  min={1990}
                  max={2100}
                  value={studentForm.entryYear}
                  onChange={(e) => setStudentForm({ ...studentForm, entryYear: Number(e.target.value) })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat</label>
                <input
                  value={studentForm.address}
                  onChange={(e) => setStudentForm({ ...studentForm, address: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div className="sm:col-span-2 pt-1">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={studentForm.portalEnabled}
                    onChange={(e) =>
                      setStudentForm({ ...studentForm, portalEnabled: e.target.checked })
                    }
                    className="rounded border-slate-300 text-teal-700"
                  />
                  Tampilkan profil &amp; capaian siswa di Portal Orang Tua / Wali Murid
                </label>
              </div>
            </div>
            <ModalFooter saving={saving} onCancel={() => setStudentModal(false)} />
          </form>
        </ModalShell>
      )}

      {/* Teacher Form Modal */}
      {teacherModal && (
        <ModalShell
          title={editingTeacher ? 'Edit Data Guru' : 'Tambah Guru / Pendidik'}
          onClose={() => setTeacherModal(false)}
        >
          <form onSubmit={saveTeacher} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Lembaga *</label>
                <select
                  disabled={Boolean(editingTeacher) || !isSuperAdmin}
                  value={teacherForm.institutionId}
                  onChange={(e) => setTeacherForm({ ...teacherForm, institutionId: e.target.value as InstitutionId })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm disabled:bg-slate-100"
                >
                  {INSTITUTION_LIST.map((i) => (
                    <option key={i.id} value={i.id}>{i.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">NIP / Kode Guru</label>
                <input
                  maxLength={40}
                  value={teacherForm.nip}
                  onChange={(e) => setTeacherForm({ ...teacherForm, nip: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap *</label>
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  value={teacherForm.fullName}
                  onChange={(e) => setTeacherForm({ ...teacherForm, fullName: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Jenis Kelamin</label>
                <select
                  value={teacherForm.gender}
                  onChange={(e) => setTeacherForm({ ...teacherForm, gender: e.target.value as 'L' | 'P' })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="L">Laki-laki</option>
                  <option value="P">Perempuan</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Bidang / Spesialisasi</label>
                <input
                  maxLength={80}
                  value={teacherForm.specialization}
                  onChange={(e) => setTeacherForm({ ...teacherForm, specialization: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Telepon</label>
                <input
                  maxLength={30}
                  value={teacherForm.phone}
                  onChange={(e) => setTeacherForm({ ...teacherForm, phone: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email (Opsional)</label>
                <input
                  type="email"
                  maxLength={150}
                  placeholder="guru@domain.com"
                  value={teacherForm.email}
                  onChange={(e) => setTeacherForm({ ...teacherForm, email: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                <select
                  value={teacherForm.status}
                  onChange={(e) => setTeacherForm({ ...teacherForm, status: e.target.value as 'aktif' | 'nonaktif' })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="aktif">Aktif</option>
                  <option value="nonaktif">Nonaktif</option>
                </select>
              </div>
            </div>
            <ModalFooter saving={saving} onCancel={() => setTeacherModal(false)} />
          </form>
        </ModalShell>
      )}

      {/* Class Form Modal */}
      {classModal && (
        <ModalShell
          title={editingClass ? 'Edit Data Kelas' : 'Tambah Kelas Baru'}
          onClose={() => setClassModal(false)}
        >
          <form onSubmit={saveClass} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Lembaga *</label>
              <select
                disabled={Boolean(editingClass) || !isSuperAdmin}
                value={classForm.institutionId}
                onChange={(e) => setClassForm({ ...classForm, institutionId: e.target.value as InstitutionId })}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm disabled:bg-slate-100"
              >
                {INSTITUTION_LIST.map((i) => (
                  <option key={i.id} value={i.id}>{i.name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Kelas *</label>
                <input
                  required
                  value={classForm.name}
                  onChange={(e) => setClassForm({ ...classForm, name: e.target.value })}
                  placeholder="cth. Kelas 1A"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tingkat / Jenjang</label>
                <input
                  value={classForm.level}
                  onChange={(e) => setClassForm({ ...classForm, level: e.target.value })}
                  placeholder="cth. Kelas 1"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Wali Kelas</label>
                <select
                  value={classForm.homeroomTeacherId}
                  onChange={(e) => setClassForm({ ...classForm, homeroomTeacherId: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="">-- Belum Ditentukan --</option>
                  {teachers
                    .filter((t) => t.institutionId === classForm.institutionId)
                    .map((t) => (
                      <option key={t.id} value={t.id}>{t.fullName}</option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kapasitas</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={classForm.capacity}
                  onChange={(e) => setClassForm({ ...classForm, capacity: Number(e.target.value) })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tahun Ajaran</label>
              <select
                value={classForm.academicYearId}
                onChange={(e) => setClassForm({ ...classForm, academicYearId: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
              >
                <option value="">-- Gunakan Tahun Ajaran Aktif --</option>
                {academicYears.map((ay) => (
                  <option key={ay.id} value={ay.id}>
                    {ay.name} ({ay.semester}){ay.isActive ? ' · Aktif' : ''}
                  </option>
                ))}
              </select>
            </div>
            <ModalFooter saving={saving} onCancel={() => setClassModal(false)} />
          </form>
        </ModalShell>
      )}

      {/* Subject Form Modal */}
      {subjectModal && (
        <ModalShell
          title={editingSubject ? 'Edit Mata Pelajaran' : 'Tambah Mata Pelajaran'}
          onClose={() => setSubjectModal(false)}
        >
          <form onSubmit={saveSubject} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Lembaga *</label>
              <select
                disabled={Boolean(editingSubject) || !isSuperAdmin}
                value={subjectForm.institutionId}
                onChange={(e) => setSubjectForm({ ...subjectForm, institutionId: e.target.value as InstitutionId })}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm disabled:bg-slate-100"
              >
                {INSTITUTION_LIST.map((i) => (
                  <option key={i.id} value={i.id}>{i.name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kode Mapel</label>
                <input
                  value={subjectForm.code}
                  onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">KKM (0-100) *</label>
                <input
                  type="number"
                  required
                  min={0}
                  max={100}
                  value={subjectForm.kkm}
                  onChange={(e) => setSubjectForm({ ...subjectForm, kkm: Number(e.target.value) })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Mata Pelajaran *</label>
              <input
                required
                value={subjectForm.name}
                onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori *</label>
              <select
                value={subjectForm.category}
                onChange={(e) => setSubjectForm({ ...subjectForm, category: e.target.value as Subject['category'] })}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
              >
                <option value="Umum">Umum</option>
                <option value="Keagamaan">Keagamaan</option>
                <option value="Tahfidz">Tahfidz</option>
                <option value="Muatan Lokal">Muatan Lokal</option>
              </select>
            </div>
            <ModalFooter saving={saving} onCancel={() => setSubjectModal(false)} />
          </form>
        </ModalShell>
      )}

      {/* Academic Year Modal */}
      {yearModal && (
        <ModalShell
          title={editingYear ? 'Edit Tahun Ajaran' : 'Tambah Tahun Ajaran'}
          onClose={() => setYearModal(false)}
        >
          <form onSubmit={saveAcademicYear} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tahun Ajaran *</label>
                <input
                  required
                  value={yearForm.name}
                  onChange={(e) => setYearForm({ ...yearForm, name: e.target.value })}
                  placeholder="2026/2027"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Semester *</label>
                <select
                  value={yearForm.semester}
                  onChange={(e) => setYearForm({ ...yearForm, semester: e.target.value as 'Ganjil' | 'Genap' })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="Ganjil">Ganjil</option>
                  <option value="Genap">Genap</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Mulai</label>
                <input
                  type="date"
                  value={yearForm.startDate}
                  onChange={(e) => setYearForm({ ...yearForm, startDate: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Selesai</label>
                <input
                  type="date"
                  value={yearForm.endDate}
                  onChange={(e) => setYearForm({ ...yearForm, endDate: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={yearForm.isActive}
                onChange={(e) => setYearForm({ ...yearForm, isActive: e.target.checked })}
                className="rounded border-slate-300 text-teal-700"
              />
              Jadikan Tahun Ajaran Aktif
            </label>
            <ModalFooter saving={saving} onCancel={() => setYearModal(false)} />
          </form>
        </ModalShell>
      )}

      {/* Import Excel/CSV Modal */}
      {importModal && (
        <ModalShell
          title="Impor Data Siswa (Excel / CSV)"
          onClose={() => !importing && setImportModal(false)}
          maxWidth="max-w-3xl"
        >
          <div className="space-y-4">
            <div className="bg-teal-50/70 border border-teal-200 rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-teal-950 space-y-1">
                <p className="font-semibold">Panduan Format Spreadsheet</p>
                <p className="text-teal-800 leading-relaxed">
                  Mendukung berkas <span className="font-mono font-semibold">.xlsx</span>,{' '}
                  <span className="font-mono font-semibold">.xls</span>, dan{' '}
                  <span className="font-mono font-semibold">.csv</span> (pemisah koma maupun titik koma).
                  Kolom wajib: <span className="font-semibold">Nama Lengkap</span> (NIS otomatis dibuat jika dikosongkan).
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const firstCls = classes.find((c) => c.institutionId === importInstId);
                  downloadStudentImportTemplate(
                    firstCls?.name || 'Kelas 1A',
                    importInstId.toUpperCase()
                  );
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-teal-300 text-teal-800 text-xs font-semibold hover:bg-teal-50 cursor-pointer shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh Template Excel
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Lembaga Tujuan Default
                </label>
                <select
                  value={importInstId}
                  disabled={!isSuperAdmin || importing}
                  onChange={(e) => {
                    const nextInst = e.target.value as InstitutionId;
                    setImportInstId(nextInst);
                    const firstCls = classes.find((c) => c.institutionId === nextInst);
                    setImportFallbackClassId(firstCls?.id || '');
                  }}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm disabled:bg-slate-50"
                >
                  {INSTITUTION_LIST.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kelas Default (Jika Kolom Kelas Kosong)
                </label>
                <select
                  value={importFallbackClassId}
                  disabled={importing}
                  onChange={(e) => setImportFallbackClassId(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  {classes.filter((c) => c.institutionId === importInstId).length === 0 ? (
                    <option value="">Belum ada kelas di lembaga ini</option>
                  ) : (
                    classes
                      .filter((c) => c.institutionId === importInstId)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))
                  )}
                </select>
              </div>
            </div>

            <div>
              <input
                ref={importInputRef}
                type="file"
                accept=".xlsx,.xls,.csv,.tsv"
                onChange={handleImportFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={importing}
                onClick={() => importInputRef.current?.click()}
                className="w-full py-5 px-4 rounded-xl border-2 border-dashed border-slate-300 hover:border-teal-500 hover:bg-teal-50/30 transition-colors flex flex-col items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <FileSpreadsheet className="w-6 h-6 text-teal-700" />
                <span className="text-xs font-semibold text-slate-800">
                  {importFileName ? `Berkas terpilih: ${importFileName}` : 'Klik untuk memilih berkas Excel (.xlsx / .xls) atau CSV'}
                </span>
                <span className="text-[11px] text-slate-500">
                  {importRows.length > 0
                    ? `${importRows.length} baris siswa siap diproses${importSkippedInvalid > 0 ? ` (${importSkippedInvalid} baris tanpa nama dilewati)` : ''}`
                    : 'Anda dapat langsung mengimpor ulang berkas hasil Ekspor Excel dari aplikasi ini'}
                </span>
              </button>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={importSkipDuplicates}
                disabled={importing}
                onChange={(e) => setImportSkipDuplicates(e.target.checked)}
                className="rounded border-slate-300 text-teal-700"
              />
              Lewati baris jika NIS sudah terdaftar di lembaga yang sama (cegah duplikat)
            </label>

            {importRows.length > 0 && (
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">
                    Pratinjau Data ({Math.min(importRows.length, 8)} dari {importRows.length} siswa)
                  </span>
                  {importRows.some((r) => r.nisGenerated) && (
                    <span className="text-[#9A6E1C] font-medium">
                      Sebagian NIS kosong akan dibuat otomatis
                    </span>
                  )}
                </div>
                <div className="overflow-x-auto max-h-56">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/50 text-slate-600">
                        <th className="py-2 px-3">NIS</th>
                        <th className="py-2 px-3">Nama Lengkap</th>
                        <th className="py-2 px-3">L/P</th>
                        <th className="py-2 px-3">Lembaga &amp; Kelas</th>
                        <th className="py-2 px-3">Orang Tua</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {importRows.slice(0, 8).map((r, idx) => {
                        const rowInst =
                          isSuperAdmin && r.institutionHint ? r.institutionHint : importInstId;
                        const matchedCls = matchClassForImport(
                          rowInst,
                          r.className,
                          rowInst === importInstId ? importFallbackClassId : undefined
                        );
                        return (
                          <tr key={`${r.nis}_${idx}`}>
                            <td className="py-1.5 px-3 font-mono-tabular text-slate-700">
                              {r.nis}
                              {r.nisGenerated && (
                                <span className="ml-1 text-[10px] text-[#9A6E1C]">(auto)</span>
                              )}
                            </td>
                            <td className="py-1.5 px-3 font-medium text-slate-900">{r.fullName}</td>
                            <td className="py-1.5 px-3">{r.gender}</td>
                            <td className="py-1.5 px-3 text-slate-600">
                              {rowInst.toUpperCase()} · {matchedCls?.name || '-'}
                            </td>
                            <td className="py-1.5 px-3 text-slate-600">{r.parentName || '-'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {importProgress && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-slate-600">
                  <span>Menyimpan data ke database...</span>
                  <span className="font-mono-tabular font-semibold">
                    {importProgress.done} / {importProgress.total}
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-teal-600 transition-all"
                    style={{
                      width: `${Math.round((importProgress.done / Math.max(1, importProgress.total)) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                disabled={importing}
                onClick={() => setImportModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-60"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={importing || importRows.length === 0}
                onClick={executeImportStudents}
                className="px-4 py-2 rounded-lg bg-teal-700 text-white text-xs sm:text-sm font-semibold hover:bg-teal-800 cursor-pointer disabled:opacity-50"
              >
                {importing
                  ? 'Mengimpor...'
                  : `Mulai Impor (${importRows.length} Siswa)`}
              </button>
            </div>
          </div>
        </ModalShell>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Konfirmasi Penghapusan"
        message={`Anda yakin ingin menghapus data "${deleteTarget?.label}"? Tindakan ini tidak dapat dibatalkan.`}
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

export function ModalShell({
  title,
  onClose,
  children,
  maxWidth = 'max-w-xl',
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto">
      <div className={`bg-white border border-slate-200 rounded-xl w-full ${maxWidth} shadow-xl my-6`}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h3 className="text-base font-bold text-slate-900 font-display">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function ModalFooter({
  saving,
  onCancel,
  submitLabel = 'Simpan Data',
}: {
  saving: boolean;
  onCancel: () => void;
  submitLabel?: string;
}) {
  return (
    <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
      <button
        type="button"
        onClick={onCancel}
        disabled={saving}
        className="px-4 py-2 rounded-lg border border-slate-200 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
      >
        Batal
      </button>
      <button
        type="submit"
        disabled={saving}
        className="px-4 py-2 rounded-lg bg-teal-700 text-white text-xs sm:text-sm font-semibold hover:bg-teal-800 cursor-pointer disabled:opacity-60"
      >
        {saving ? 'Menyimpan...' : submitLabel}
      </button>
    </div>
  );
}
