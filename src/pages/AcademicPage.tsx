import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LineChart,
  Line,
  Legend,
} from 'recharts';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Download,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Globe,
  CheckCheck,
  BookCheck,
  MessageCircle,
} from 'lucide-react';
import { useData } from '../contexts/DataContext';
import { useAuth } from '../contexts/AuthContext';
import {
  Grade,
  INSTITUTION_LIST,
  InstitutionId,
  PublicationStatus,
  StudentReport,
} from '../types';
import {
  createDocument,
  deleteDocument,
  generateDocId,
  recordActivityLog,
  syncStudentPortalProjection,
  updateDocument,
} from '../services/firestoreService';
import { formatFirestoreErrorMessage } from '../firebase';
import { computeStudentTahfidzSummary } from '../utils/quranData';
import { exportToCsv, exportToExcel, exportToPdf } from '../utils/exportUtils';
import { ConfirmModal } from '../components/ConfirmModal';
import { DataTablePagination } from '../components/DataTablePagination';
import { ModalFooter, ModalShell } from './MasterDataPage';

export type AcademicTab = 'dashboard' | 'input' | 'rekap' | 'riwayat';

export function AcademicPage({ tab }: { tab: AcademicTab }) {
  const { userProfile } = useAuth();
  const {
    institutions,
    academicYears,
    classes,
    subjects,
    students,
    grades,
    achievements,
    tahfidzRecords,
    tahfidzTargets,
    studentReports,
    parentAnnouncements,
    selectedInstitution,
    isSuperAdmin,
    canWriteTeaching,
    showToast,
  } = useData();

  const [filterClassId, setFilterClassId] = useState('all');
  const [filterSubjectId, setFilterSubjectId] = useState('all');
  const [filterYearId, setFilterYearId] = useState('all');
  const [filterSemester, setFilterSemester] = useState<'all' | 'Ganjil' | 'Genap'>('all');
  const [search, setSearch] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    setPage(1);
  }, [tab]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Grade | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Grade | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [bulkPublishing, setBulkPublishing] = useState(false);

  // Student Report Modal
  const [reportModal, setReportModal] = useState(false);
  const [savingReport, setSavingReport] = useState(false);
  const [reportForm, setReportForm] = useState({
    institutionId: (selectedInstitution === 'all' ? 'sdit' : selectedInstitution) as InstitutionId,
    studentId: '',
    academicYearId: '',
    semester: 'Ganjil' as 'Ganjil' | 'Genap',
    homeroomNotes: '',
  });

  const [form, setForm] = useState({
    institutionId: (selectedInstitution === 'all' ? 'sdit' : selectedInstitution) as InstitutionId,
    studentId: '',
    academicYearId: '',
    semester: 'Ganjil' as 'Ganjil' | 'Genap',
    subjectId: '',
    taskScore: 80,
    practiceScore: 80,
    examScore: 80,
    notes: '',
    learningDescription: '',
    publicationStatus: 'draf' as PublicationStatus,
  });

  const matchInst = (instId: string) =>
    selectedInstitution === 'all' || instId === selectedInstitution;

  const getWeights = (instId: InstitutionId) => {
    const inst = institutions.find((i) => i.id === instId);
    return inst?.gradeWeights || { task: 30, practice: 30, exam: 40 };
  };

  const computedPreviewFinal = useMemo(() => {
    const w = getWeights(form.institutionId);
    const val =
      (Number(form.taskScore) * w.task +
        Number(form.practiceScore) * w.practice +
        Number(form.examScore) * w.exam) /
      100;
    return Number(val.toFixed(1));
  }, [form.institutionId, form.taskScore, form.practiceScore, form.examScore, institutions]);

  const filteredGrades = useMemo(() => {
    const q = search.trim().toLowerCase();
    return grades.filter((g) => {
      if (!matchInst(g.institutionId)) return false;
      if (filterClassId !== 'all' && g.classId !== filterClassId) return false;
      if (filterSubjectId !== 'all' && g.subjectId !== filterSubjectId) return false;
      if (filterYearId !== 'all' && g.academicYearId !== filterYearId) return false;
      if (filterSemester !== 'all' && g.semester !== filterSemester) return false;
      if (
        q &&
        !(g.studentName || '').toLowerCase().includes(q) &&
        !(g.subjectName || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [grades, selectedInstitution, filterClassId, filterSubjectId, filterYearId, filterSemester, search]);

  const dashboardStats = useMemo(() => {
    const byInst = INSTITUTION_LIST.filter((i) => matchInst(i.id)).map((i) => {
      const list = filteredGrades.filter((g) => g.institutionId === i.id);
      const avg =
        list.length > 0
          ? Number((list.reduce((a, b) => a + b.finalScore, 0) / list.length).toFixed(1))
          : 0;
      return { name: i.code, RataRata: avg };
    });

    const byClass = classes
      .filter((c) => matchInst(c.institutionId))
      .map((c) => {
        const list = filteredGrades.filter((g) => g.classId === c.id);
        const avg =
          list.length > 0
            ? Number((list.reduce((a, b) => a + b.finalScore, 0) / list.length).toFixed(1))
            : 0;
        return { name: `${c.name} (${c.institutionId.toUpperCase()})`, RataRata: avg, count: list.length };
      })
      .filter((c) => c.count > 0);

    const bySubject = subjects
      .filter((s) => matchInst(s.institutionId))
      .map((s) => {
        const list = filteredGrades.filter((g) => g.subjectId === s.id);
        const avg =
          list.length > 0
            ? Number((list.reduce((a, b) => a + b.finalScore, 0) / list.length).toFixed(1))
            : 0;
        return { id: s.id, name: s.name, inst: s.institutionId.toUpperCase(), kkm: s.kkm, avg, count: list.length };
      });

    // Per student averages
    const studentMap = new Map<string, { name: string; inst: string; className: string; scores: number[] }>();
    for (const g of filteredGrades) {
      const cur = studentMap.get(g.studentId) || {
        name: g.studentName || g.studentId,
        inst: g.institutionId.toUpperCase(),
        className: g.className || '-',
        scores: [],
      };
      cur.scores.push(g.finalScore);
      studentMap.set(g.studentId, cur);
    }
    const studentAvgs = Array.from(studentMap.entries()).map(([id, v]) => ({
      id,
      name: v.name,
      inst: v.inst,
      className: v.className,
      avg: Number((v.scores.reduce((a, b) => a + b, 0) / v.scores.length).toFixed(1)),
      count: v.scores.length,
    }));

    const topStudents = [...studentAvgs].sort((a, b) => b.avg - a.avg).slice(0, 6);
    const supportStudents = studentAvgs.filter((s) => s.avg < 75).sort((a, b) => a.avg - b.avg);

    // Per Semester comparison
    const semesterMap = new Map<string, number[]>();
    for (const g of grades.filter((x) => matchInst(x.institutionId))) {
      const label = `${g.academicYearName || 'TA'} ${g.semester}`;
      const arr = semesterMap.get(label) || [];
      arr.push(g.finalScore);
      semesterMap.set(label, arr);
    }
    const semesterTrend = Array.from(semesterMap.entries()).map(([periode, arr]) => ({
      periode,
      RataRata: Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1)),
    }));

    return { byInst, byClass, bySubject, topStudents, supportStudents, semesterTrend };
  }, [filteredGrades, grades, classes, subjects, selectedInstitution]);

  const openNew = () => {
    const defInst: InstitutionId = selectedInstitution === 'all' ? 'sdit' : selectedInstitution;
    const firstStd = students.find((s) => s.institutionId === defInst && s.status === 'aktif');
    const firstSub = subjects.find((s) => s.institutionId === defInst);
    const activeAy = academicYears.find((y) => y.isActive) || academicYears[0];
    setEditing(null);
    setForm({
      institutionId: defInst,
      studentId: firstStd?.id || '',
      academicYearId: activeAy?.id || '',
      semester: activeAy?.semester || 'Ganjil',
      subjectId: firstSub?.id || '',
      taskScore: 80,
      practiceScore: 80,
      examScore: 80,
      notes: '',
      learningDescription: '',
      publicationStatus: 'draf',
    });
    setModalOpen(true);
  };

  const openEdit = (g: Grade) => {
    setEditing(g);
    setForm({
      institutionId: g.institutionId,
      studentId: g.studentId,
      academicYearId: g.academicYearId,
      semester: g.semester,
      subjectId: g.subjectId,
      taskScore: g.taskScore,
      practiceScore: g.practiceScore,
      examScore: g.examScore,
      notes: g.notes || '',
      learningDescription: g.learningDescription || '',
      publicationStatus: g.publicationStatus || 'draf',
    });
    setModalOpen(true);
  };

  const syncPortalForStudent = async (
    studentId: string,
    overrideGrades?: Grade[],
    overrideReports?: StudentReport[]
  ) => {
    const st = students.find((s) => s.id === studentId);
    if (!st) return;
    const inst = institutions.find((i) => i.id === st.institutionId);
    await syncStudentPortalProjection({
      student: st,
      institution: inst,
      academicYears,
      classes,
      subjects,
      grades: overrideGrades || grades,
      achievements,
      tahfidzRecords,
      tahfidzTargets,
      studentReports: overrideReports || studentReports,
      parentAnnouncements,
      actorUid: userProfile?.uid,
    });
  };

  const saveGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    if (!form.studentId || !form.subjectId || !form.academicYearId) {
      showToast('error', 'Data Belum Lengkap', 'Pilih siswa, mata pelajaran, dan tahun ajaran.');
      return;
    }
    setSaving(true);
    try {
      const student = students.find((s) => s.id === form.studentId);
      const subject = subjects.find((s) => s.id === form.subjectId);
      const ay = academicYears.find((y) => y.id === form.academicYearId);
      const nowIso = new Date().toISOString().slice(0, 10);
      const isPub = form.publicationStatus === 'dipublikasikan';

      const payload = {
        institutionId: form.institutionId,
        studentId: form.studentId,
        studentName: student?.fullName || editing?.studentName || '',
        classId: student?.classId || editing?.classId || '',
        className: student?.className || editing?.className || '',
        academicYearId: form.academicYearId,
        academicYearName: ay?.name || editing?.academicYearName || '',
        semester: form.semester,
        subjectId: form.subjectId,
        subjectName: subject?.name || editing?.subjectName || '',
        taskScore: Number(form.taskScore),
        practiceScore: Number(form.practiceScore),
        examScore: Number(form.examScore),
        finalScore: computedPreviewFinal,
        notes: form.notes.trim(),
        learningDescription: form.learningDescription.trim(),
        publicationStatus: form.publicationStatus,
        publishedAt: isPub ? editing?.publishedAt || nowIso : undefined,
        publishedBy: isPub ? editing?.publishedBy || userProfile.uid : undefined,
      };

      if (editing) {
        const { institutionId: _i, ...updatable } = payload;
        await updateDocument('grades', editing.id, updatable);
        const updatedGrade: Grade = { ...editing, ...updatable };
        const nextGrades = grades.map((item) => (item.id === editing.id ? updatedGrade : item));
        await syncPortalForStudent(payload.studentId, nextGrades);
        showToast('success', 'Nilai Diperbarui', `${payload.studentName} · ${payload.subjectName}`);
      } else {
        const id = generateDocId('grd');
        await createDocument('grades', id, { ...payload, createdBy: userProfile.uid });
        const createdGrade: Grade = { id, ...payload, createdBy: userProfile.uid };
        await syncPortalForStudent(payload.studentId, [...grades, createdGrade]);
        await recordActivityLog({
          institutionId: payload.institutionId,
          userId: userProfile.uid,
          userName: userProfile.displayName,
          userRole: userProfile.role,
          action: 'CREATE',
          module: 'Nilai Akademik',
          targetId: id,
          description: `Input nilai ${payload.subjectName} untuk ${payload.studentName} (Nilai Akhir: ${payload.finalScore})`,
        });
        showToast('success', 'Nilai Tersimpan', `${payload.studentName} · Nilai Akhir ${payload.finalScore}`);
      }
      setModalOpen(false);
    } catch (err) {
      showToast('error', 'Gagal Menyimpan Nilai', formatFirestoreErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const togglePublishGrade = async (g: Grade) => {
    if (!userProfile) return;
    const nextStatus: PublicationStatus =
      g.publicationStatus === 'dipublikasikan' ? 'draf' : 'dipublikasikan';
    const nowIso = new Date().toISOString().slice(0, 10);
    try {
      const updatePayload: Record<string, unknown> = {
        publicationStatus: nextStatus,
        ...(nextStatus === 'dipublikasikan' ? { publishedAt: nowIso, publishedBy: userProfile.uid } : {}),
      };
      await updateDocument('grades', g.id, updatePayload);
      const updated: Grade = {
        ...g,
        publicationStatus: nextStatus,
        ...(nextStatus === 'dipublikasikan' ? { publishedAt: nowIso, publishedBy: userProfile.uid } : {}),
      };
      const nextGrades = grades.map((item) => (item.id === g.id ? updated : item));
      await syncPortalForStudent(g.studentId, nextGrades);
      showToast(
        'success',
        nextStatus === 'dipublikasikan' ? 'Nilai Dipublikasikan ke Portal' : 'Ditarik ke Draf',
        `${g.studentName} · ${g.subjectName}`
      );
    } catch (err) {
      showToast('error', 'Gagal Mengubah Status Publikasi', formatFirestoreErrorMessage(err));
    }
  };

  const handleBulkPublishFiltered = async () => {
    if (!userProfile) return;
    const draftGrades = filteredGrades.filter((g) => g.publicationStatus !== 'dipublikasikan');
    if (draftGrades.length === 0) {
      showToast('info', 'Semua Nilai Sudah Terpublikasi', 'Tidak ada nilai berstatus draf pada filter aktif.');
      return;
    }
    setBulkPublishing(true);
    try {
      const nowIso = new Date().toISOString().slice(0, 10);
      const updatedMap = new Map<string, Grade>();
      const affectedStudentIds = new Set<string>();
      for (const g of draftGrades) {
        await updateDocument('grades', g.id, {
          publicationStatus: 'dipublikasikan',
          publishedAt: nowIso,
          publishedBy: userProfile.uid,
        });
        updatedMap.set(g.id, {
          ...g,
          publicationStatus: 'dipublikasikan',
          publishedAt: nowIso,
          publishedBy: userProfile.uid,
        });
        affectedStudentIds.add(g.studentId);
      }
      const nextGrades = grades.map((g) => updatedMap.get(g.id) || g);
      for (const sid of affectedStudentIds) {
        await syncPortalForStudent(sid, nextGrades);
      }
      await recordActivityLog({
        institutionId: selectedInstitution,
        userId: userProfile.uid,
        userName: userProfile.displayName,
        userRole: userProfile.role,
        action: 'UPDATE',
        module: 'Publikasi Nilai Portal',
        description: `Mempublikasikan ${draftGrades.length} nilai akademik untuk ${affectedStudentIds.size} siswa ke Portal Orang Tua`,
      });
      showToast(
        'success',
        'Publikasi Nilai Berhasil',
        `${draftGrades.length} nilai (${affectedStudentIds.size} siswa) kini tampil di Portal Orang Tua.`
      );
    } catch (err) {
      showToast('error', 'Gagal Mempublikasikan Nilai Massal', formatFirestoreErrorMessage(err));
    } finally {
      setBulkPublishing(false);
    }
  };

  const openReportModal = () => {
    const defInst: InstitutionId = selectedInstitution === 'all' ? 'sdit' : selectedInstitution;
    const firstStd = students.find((s) => s.institutionId === defInst && s.status === 'aktif');
    const activeAy = academicYears.find((y) => y.isActive) || academicYears[0];
    setReportForm({
      institutionId: defInst,
      studentId: selectedStudentId || firstStd?.id || '',
      academicYearId: activeAy?.id || '',
      semester: activeAy?.semester || 'Ganjil',
      homeroomNotes: '',
    });
    setReportModal(true);
  };

  const reportPreviewStats = useMemo(() => {
    if (!reportForm.studentId) return null;
    const st = students.find((s) => s.id === reportForm.studentId);
    if (!st) return null;
    const semGrades = grades.filter(
      (g) =>
        g.studentId === st.id &&
        g.academicYearId === reportForm.academicYearId &&
        g.semester === reportForm.semester &&
        g.publicationStatus === 'dipublikasikan'
    );
    const avg =
      semGrades.length > 0
        ? Number((semGrades.reduce((a, b) => a + b.finalScore, 0) / semGrades.length).toFixed(1))
        : 0;
    const tahfidzSum = computeStudentTahfidzSummary(
      st.id,
      st.institutionId,
      st.classId,
      tahfidzRecords,
      tahfidzTargets
    );
    const pubAchCount = achievements.filter(
      (a) => a.studentId === st.id && a.publicationStatus === 'dipublikasikan'
    ).length;
    return {
      student: st,
      subjectCount: semGrades.length,
      averageScore: avg,
      tahfidzAyat: tahfidzSum.uniqueAyahs,
      achievementCount: pubAchCount,
    };
  }, [reportForm, students, grades, tahfidzRecords, tahfidzTargets, achievements]);

  const handleIssueReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile || !reportPreviewStats) return;
    if (reportPreviewStats.subjectCount === 0) {
      showToast(
        'error',
        'Belum Ada Nilai Terpublikasi',
        'Publikasikan nilai semester siswa ini terlebih dahulu sebelum menerbitkan rapor.'
      );
      return;
    }
    setSavingReport(true);
    try {
      const ay = academicYears.find((y) => y.id === reportForm.academicYearId);
      const cls = classes.find((c) => c.id === reportPreviewStats.student.classId);
      const nowIso = new Date().toISOString().slice(0, 10);
      const reportId = `rep_${reportPreviewStats.student.id}_${reportForm.academicYearId}_${reportForm.semester.toLowerCase()}`;
      const existingReport = studentReports.find((r) => r.id === reportId);
      const payload = {
        institutionId: reportPreviewStats.student.institutionId,
        studentId: reportPreviewStats.student.id,
        studentName: reportPreviewStats.student.fullName,
        classId: reportPreviewStats.student.classId,
        className: reportPreviewStats.student.className || cls?.name || '-',
        academicYearId: reportForm.academicYearId,
        academicYearName: ay?.name || '2026/2027',
        semester: reportForm.semester,
        status: 'diterbitkan' as const,
        averageScore: reportPreviewStats.averageScore,
        subjectCount: reportPreviewStats.subjectCount,
        tahfidzAyat: reportPreviewStats.tahfidzAyat,
        achievementCount: reportPreviewStats.achievementCount,
        homeroomNotes: reportForm.homeroomNotes.trim(),
        issuedAt: nowIso,
        issuedByName: cls?.homeroomTeacherName || userProfile.displayName,
      };

      let nextReports: StudentReport[];
      if (existingReport) {
        const { institutionId: _i, studentId: _s, ...updatable } = payload;
        await updateDocument('student_reports', reportId, updatable);
        nextReports = studentReports.map((r) =>
          r.id === reportId ? { ...existingReport, ...updatable } : r
        );
      } else {
        await createDocument('student_reports', reportId, { ...payload, createdBy: userProfile.uid });
        nextReports = [...studentReports, { id: reportId, ...payload, createdBy: userProfile.uid }];
      }

      await syncPortalForStudent(reportPreviewStats.student.id, grades, nextReports);
      await recordActivityLog({
        institutionId: payload.institutionId,
        userId: userProfile.uid,
        userName: userProfile.displayName,
        userRole: userProfile.role,
        action: existingReport ? 'UPDATE' : 'CREATE',
        module: 'Penerbitan Rapor',
        targetId: reportId,
        description: `Menerbitkan rapor ${payload.academicYearName} ${payload.semester} untuk ${payload.studentName}`,
      });
      showToast(
        'success',
        'Rapor Semester Diterbitkan',
        `Rapor ${payload.studentName} kini dapat diunduh di Portal Orang Tua.`
      );
      setReportModal(false);
    } catch (err) {
      showToast('error', 'Gagal Menerbitkan Rapor', formatFirestoreErrorMessage(err));
    } finally {
      setSavingReport(false);
    }
  };

  const openWhatsappAcademic = (g: Grade) => {
    const st = students.find((s) => s.id === g.studentId);
    const rawPhone = (st?.parentPhone || '').replace(/[^0-9]/g, '');
    const waPhone = rawPhone.startsWith('0') ? `62${rawPhone.slice(1)}` : rawPhone;
    const msg = encodeURIComponent(
      `Assalamu'alaikum Bapak/Ibu ${st?.parentName || 'Wali Murid'}, informasi dari Rumah Qur'an Temi: Nilai mata pelajaran ${g.subjectName} (${g.academicYearName} ${g.semester}) untuk ananda ${g.studentName} telah dipublikasikan di Portal Orang Tua.`
    );
    const url = waPhone ? `https://wa.me/${waPhone}?text=${msg}` : `https://wa.me/?text=${msg}`;
    window.location.assign(url);
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !userProfile) return;
    setDeleting(true);
    try {
      await deleteDocument('grades', deleteTarget.id);
      const remaining = grades.filter((item) => item.id !== deleteTarget.id);
      await syncPortalForStudent(deleteTarget.studentId, remaining);
      await recordActivityLog({
        institutionId: deleteTarget.institutionId,
        userId: userProfile.uid,
        userName: userProfile.displayName,
        userRole: userProfile.role,
        action: 'DELETE',
        module: 'Nilai Akademik',
        targetId: deleteTarget.id,
        description: `Menghapus nilai ${deleteTarget.subjectName} siswa ${deleteTarget.studentName}`,
      });
      showToast('success', 'Nilai Dihapus');
      setDeleteTarget(null);
    } catch (err) {
      showToast('error', 'Gagal Menghapus Nilai', formatFirestoreErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = (format: 'excel' | 'csv' | 'pdf') => {
    const fileName = `Rekap_Nilai_Akademik_${new Date().toISOString().slice(0, 10)}`;
    if (format === 'pdf') {
      exportToPdf({
        title: 'Rekap Nilai Akademik Siswa',
        institutionScope: selectedInstitution,
        columns: ['Siswa', 'Lembaga', 'Kelas', 'Mata Pelajaran', 'Semester', 'Tugas', 'Praktik', 'Ujian', 'Nilai Akhir'],
        rows: filteredGrades.map((g) => [
          g.studentName || '-',
          g.institutionId.toUpperCase(),
          g.className || '-',
          g.subjectName || '-',
          `${g.academicYearName || ''} ${g.semester}`,
          g.taskScore,
          g.practiceScore,
          g.examScore,
          g.finalScore,
        ]),
        fileName,
      });
    } else {
      const rows = filteredGrades.map((g) => ({
        Siswa: g.studentName || '-',
        Lembaga: g.institutionId.toUpperCase(),
        Kelas: g.className || '-',
        'Tahun Ajaran': g.academicYearName || '-',
        Semester: g.semester,
        'Mata Pelajaran': g.subjectName || '-',
        Tugas: g.taskScore,
        Praktik: g.practiceScore,
        Ujian: g.examScore,
        'Nilai Akhir': g.finalScore,
        Catatan: g.notes || '-',
      }));
      if (format === 'excel') exportToExcel(rows, fileName, 'Rekap Nilai');
      else exportToCsv(rows, fileName);
    }
    showToast('info', 'Rekap Nilai Diunduh');
  };

  const paginatedGrades = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredGrades.slice(start, start + pageSize);
  }, [filteredGrades, page]);

  const studentProfileGrades = useMemo(() => {
    if (!selectedStudentId) return [];
    return grades.filter((g) => g.studentId === selectedStudentId);
  }, [grades, selectedStudentId]);

  const activeWeights = getWeights(form.institutionId);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 font-display">
            {tab === 'dashboard'
              ? 'Dashboard Nilai Akademik'
              : tab === 'input'
              ? 'Input & Pengelolaan Nilai Siswa'
              : tab === 'rekap'
              ? 'Rekap Nilai Akademik'
              : 'Profil & Riwayat Akademik Siswa'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Nilai akhir dihitung otomatis sesuai bobot penilaian masing-masing lembaga (dapat disesuaikan di Pengaturan Lembaga).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {(tab === 'rekap' || tab === 'input') && (
            <>
              <button
                type="button"
                onClick={() => handleExport('excel')}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700" />
                Excel
              </button>
              <button
                type="button"
                onClick={() => handleExport('csv')}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => handleExport('pdf')}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-[#C8922B]" />
                PDF
              </button>
            </>
          )}
          {canWriteTeaching && (
            <>
              {(tab === 'input' || tab === 'rekap') && (
                <button
                  type="button"
                  onClick={handleBulkPublishFiltered}
                  disabled={bulkPublishing}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-teal-700 bg-teal-50 text-teal-800 text-xs font-semibold hover:bg-teal-100 cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  {bulkPublishing ? 'Mempublikasikan...' : 'Publikasikan ke Portal'}
                </button>
              )}
              <button
                type="button"
                onClick={openReportModal}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold hover:bg-amber-100 cursor-pointer whitespace-nowrap"
              >
                <BookCheck className="w-3.5 h-3.5 text-[#C8922B]" />
                Terbitkan Rapor Semester
              </button>
              <button
                type="button"
                onClick={openNew}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Input Nilai Baru
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filters */}
      {tab !== 'riwayat' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari siswa atau mata pelajaran..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 text-xs sm:text-sm"
            />
          </div>
          <select
            value={filterClassId}
            onChange={(e) => {
              setFilterClassId(e.target.value);
              setPage(1);
            }}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700"
          >
            <option value="all">Semua Kelas</option>
            {classes
              .filter((c) => matchInst(c.institutionId))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.institutionId.toUpperCase()})
                </option>
              ))}
          </select>
          <select
            value={filterSubjectId}
            onChange={(e) => {
              setFilterSubjectId(e.target.value);
              setPage(1);
            }}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700"
          >
            <option value="all">Semua Mata Pelajaran</option>
            {subjects
              .filter((s) => matchInst(s.institutionId))
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.institutionId.toUpperCase()})
                </option>
              ))}
          </select>
          <select
            value={filterYearId}
            onChange={(e) => setFilterYearId(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700"
          >
            <option value="all">Semua Tahun Ajaran</option>
            {academicYears.map((ay) => (
              <option key={ay.id} value={ay.id}>
                TA {ay.name} ({ay.semester}){ay.isActive ? ' · Aktif' : ''}
              </option>
            ))}
          </select>
          <select
            value={filterSemester}
            onChange={(e) => setFilterSemester(e.target.value as 'all' | 'Ganjil' | 'Genap')}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700"
          >
            <option value="all">Semua Semester</option>
            <option value="Ganjil">Ganjil</option>
            <option value="Genap">Genap</option>
          </select>
        </div>
      )}

      {tab === 'dashboard' && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">
                Rata-rata Nilai Setiap Lembaga
              </h3>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dashboardStats.byInst}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="RataRata" name="Rata-rata Nilai" fill="#0D9488" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">
                Perkembangan &amp; Perbandingan Nilai Antarsemester
              </h3>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={dashboardStats.semesterTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="periode" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line type="monotone" dataKey="RataRata" name="Rata-rata Nilai" stroke="#C8922B" strokeWidth={2.5} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">Siswa dengan Nilai Tertinggi</h3>
              </div>
              <div className="divide-y divide-slate-100">
                {dashboardStats.topStudents.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500 text-center">Belum ada data nilai.</p>
                ) : (
                  dashboardStats.topStudents.map((s) => (
                    <div key={s.id} className="px-5 py-3 flex items-center justify-between text-sm">
                      <div>
                        <p className="font-semibold text-slate-900">{s.name}</p>
                        <p className="text-xs text-slate-500">{s.inst} · {s.className}</p>
                      </div>
                      <span className="font-mono-tabular font-bold text-teal-700">{s.avg}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">
                  Siswa Membutuhkan Pendampingan (Rata-rata &lt; 75)
                </h3>
              </div>
              <div className="divide-y divide-slate-100">
                {dashboardStats.supportStudents.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500 text-center">
                    Tidak ada siswa di bawah batas rata-rata 75.
                  </p>
                ) : (
                  dashboardStats.supportStudents.map((s) => (
                    <div key={s.id} className="px-5 py-3 flex items-center justify-between text-sm">
                      <div>
                        <p className="font-semibold text-slate-900">{s.name}</p>
                        <p className="text-xs text-slate-500">{s.inst} · {s.className}</p>
                      </div>
                      <span className="font-mono-tabular font-bold text-red-600">{s.avg}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                Rekap Nilai Berdasarkan Mata Pelajaran &amp; Kelas
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Mata Pelajaran</th>
                    <th className="py-3 px-4">Lembaga</th>
                    <th className="py-3 px-4 text-right">KKM</th>
                    <th className="py-3 px-4 text-right">Jumlah Nilai</th>
                    <th className="py-3 px-4 text-right">Rata-rata</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dashboardStats.bySubject.map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-medium text-slate-900">{sub.name}</td>
                      <td className="py-3 px-4 text-xs font-semibold text-teal-800">{sub.inst}</td>
                      <td className="py-3 px-4 text-right font-mono-tabular">{sub.kkm}</td>
                      <td className="py-3 px-4 text-right font-mono-tabular">{sub.count}</td>
                      <td className="py-3 px-4 text-right font-mono-tabular font-bold text-slate-900">
                        {sub.avg || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {(tab === 'input' || tab === 'rekap') && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Siswa</th>
                  <th className="py-3 px-4">Lembaga &amp; Kelas</th>
                  <th className="py-3 px-4">Mata Pelajaran</th>
                  <th className="py-3 px-4">Semester</th>
                  <th className="py-3 px-4 text-right">Tugas</th>
                  <th className="py-3 px-4 text-right">Praktik</th>
                  <th className="py-3 px-4 text-right">Ujian</th>
                  <th className="py-3 px-4 text-right">Nilai Akhir</th>
                  <th className="py-3 px-4">Portal</th>
                  {canWriteTeaching && <th className="py-3 px-4 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedGrades.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-sm text-slate-500">
                      Belum ada data nilai yang tercatat.
                    </td>
                  </tr>
                ) : (
                  paginatedGrades.map((g) => (
                    <tr key={g.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-semibold text-slate-900">{g.studentName}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {g.institutionId.toUpperCase()} · {g.className}
                      </td>
                      <td className="py-3 px-4 text-slate-800">{g.subjectName}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {g.academicYearName} · {g.semester}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular">{g.taskScore}</td>
                      <td className="py-3 px-4 text-right font-mono-tabular">{g.practiceScore}</td>
                      <td className="py-3 px-4 text-right font-mono-tabular">{g.examScore}</td>
                      <td className="py-3 px-4 text-right font-mono-tabular font-bold text-teal-700">
                        {g.finalScore}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium">
                        <span className={g.publicationStatus === 'dipublikasikan' ? 'text-teal-700' : 'text-amber-700'}>
                          {g.publicationStatus === 'dipublikasikan' ? 'Terpublikasi' : 'Draf'}
                        </span>
                      </td>
                      {canWriteTeaching && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => togglePublishGrade(g)}
                            title={
                              g.publicationStatus === 'dipublikasikan'
                                ? 'Tarik dari Portal Orang Tua'
                                : 'Validasi & Publikasikan ke Portal Orang Tua'
                            }
                            className={`p-1.5 rounded-md cursor-pointer ${
                              g.publicationStatus === 'dipublikasikan'
                                ? 'text-teal-700 bg-teal-50 hover:bg-teal-100'
                                : 'text-slate-500 hover:text-teal-700 hover:bg-teal-50'
                            }`}
                          >
                            <Globe className="w-4 h-4" />
                          </button>
                          {g.publicationStatus === 'dipublikasikan' && (
                            <button
                              type="button"
                              onClick={() => openWhatsappAcademic(g)}
                              title="Kabari Orang Tua via WhatsApp"
                              className="p-1.5 rounded-md text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer ml-0.5"
                            >
                              <MessageCircle className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEdit(g)}
                            className="p-1.5 rounded-md text-slate-500 hover:text-teal-700 hover:bg-teal-50 cursor-pointer ml-0.5"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(g)}
                            className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer ml-0.5"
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
          </div>
          <DataTablePagination
            totalItems={filteredGrades.length}
            pageSize={pageSize}
            currentPage={page}
            onPageChange={setPage}
          />
        </div>
      )}

      {tab === 'riwayat' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="text-sm font-semibold text-slate-900">
              Profil Akademik Siswa
            </label>
            <select
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-200 text-sm min-w-[260px]"
            >
              <option value="">-- Pilih Siswa --</option>
              {students
                .filter((s) => matchInst(s.institutionId))
                .sort((a, b) => a.fullName.localeCompare(b.fullName))
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.institutionId.toUpperCase()} - {s.className})
                  </option>
                ))}
            </select>
          </div>

          {!selectedStudentId ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Pilih siswa untuk melihat seluruh riwayat nilai tugas, praktik, ujian, dan rata-ratanya.
            </p>
          ) : studentProfileGrades.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Siswa ini belum memiliki nilai akademik tercatat.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="bg-teal-50/70 border border-teal-200 rounded-lg p-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <GraduationCap className="w-5 h-5 text-teal-700" />
                  <span className="text-sm font-semibold text-teal-950">
                    Rata-rata Kumulatif ({studentProfileGrades.length} mata pelajaran)
                  </span>
                </div>
                <span className="text-xl font-bold font-mono-tabular text-teal-800">
                  {(
                    studentProfileGrades.reduce((a, b) => a + b.finalScore, 0) /
                    studentProfileGrades.length
                  ).toFixed(1)}
                </span>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-4">Tahun Ajaran / Semester</th>
                      <th className="py-2.5 px-4">Mata Pelajaran</th>
                      <th className="py-2.5 px-4 text-right">Tugas</th>
                      <th className="py-2.5 px-4 text-right">Praktik</th>
                      <th className="py-2.5 px-4 text-right">Ujian</th>
                      <th className="py-2.5 px-4 text-right">Nilai Akhir</th>
                      <th className="py-2.5 px-4">Deskripsi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {studentProfileGrades.map((g) => (
                      <tr key={g.id}>
                        <td className="py-2.5 px-4 text-xs text-slate-600">
                          {g.academicYearName} · {g.semester}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-slate-900">{g.subjectName}</td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular">{g.taskScore}</td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular">{g.practiceScore}</td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular">{g.examScore}</td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular font-bold text-teal-700">
                          {g.finalScore}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-500">{g.notes || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Input Grade Modal */}
      {modalOpen && (
        <ModalShell
          title={editing ? 'Edit Nilai Siswa' : 'Input Nilai Akademik Siswa'}
          onClose={() => setModalOpen(false)}
        >
          <form onSubmit={saveGrade} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Lembaga *</label>
                <select
                  disabled={Boolean(editing) || !isSuperAdmin}
                  value={form.institutionId}
                  onChange={(e) => {
                    const inst = e.target.value as InstitutionId;
                    const firstStd = students.find((s) => s.institutionId === inst && s.status === 'aktif');
                    const firstSub = subjects.find((s) => s.institutionId === inst);
                    setForm({
                      ...form,
                      institutionId: inst,
                      studentId: firstStd?.id || '',
                      subjectId: firstSub?.id || '',
                    });
                  }}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm disabled:bg-slate-100"
                >
                  {INSTITUTION_LIST.map((i) => (
                    <option key={i.id} value={i.id}>{i.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Siswa *</label>
                <select
                  required
                  value={form.studentId}
                  onChange={(e) => setForm({ ...form, studentId: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="">-- Pilih Siswa --</option>
                  {students
                    .filter((s) => s.institutionId === form.institutionId)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({s.className})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tahun Ajaran *</label>
                <select
                  required
                  value={form.academicYearId}
                  onChange={(e) => setForm({ ...form, academicYearId: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="">-- Pilih Tahun Ajaran --</option>
                  {academicYears.map((ay) => (
                    <option key={ay.id} value={ay.id}>{ay.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Semester *</label>
                <select
                  value={form.semester}
                  onChange={(e) => setForm({ ...form, semester: e.target.value as 'Ganjil' | 'Genap' })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="Ganjil">Ganjil</option>
                  <option value="Genap">Genap</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mata Pelajaran *</label>
                <select
                  required
                  value={form.subjectId}
                  onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="">-- Pilih Mata Pelajaran --</option>
                  {subjects
                    .filter((s) => s.institutionId === form.institutionId)
                    .map((s) => (
                      <option key={s.id} value={s.id}>{s.name} (KKM {s.kkm})</option>
                    ))}
                </select>
              </div>

              <div className="sm:col-span-2 bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-600">
                Bobot aktif {form.institutionId.toUpperCase()}: Tugas{' '}
                <strong className="text-slate-900">{activeWeights.task}%</strong> · Praktik{' '}
                <strong className="text-slate-900">{activeWeights.practice}%</strong> · Ujian{' '}
                <strong className="text-slate-900">{activeWeights.exam}%</strong>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nilai Tugas ({activeWeights.task}%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  required
                  value={form.taskScore}
                  onChange={(e) => setForm({ ...form, taskScore: Number(e.target.value) })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nilai Praktik ({activeWeights.practice}%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  required
                  value={form.practiceScore}
                  onChange={(e) => setForm({ ...form, practiceScore: Number(e.target.value) })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nilai Ujian ({activeWeights.exam}%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  required
                  value={form.examScore}
                  onChange={(e) => setForm({ ...form, examScore: Number(e.target.value) })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nilai Akhir Otomatis
                </label>
                <div className="h-9 px-3 rounded-lg border border-teal-200 bg-teal-50 text-teal-800 font-mono-tabular font-bold text-sm flex items-center">
                  {computedPreviewFinal}
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Deskripsi Perkembangan Belajar (Ditampilkan di Rapor &amp; Portal Orang Tua)
                </label>
                <textarea
                  rows={2}
                  value={form.learningDescription}
                  onChange={(e) => setForm({ ...form, learningDescription: e.target.value })}
                  placeholder="cth. Ananda menguasai materi dengan sangat baik dan aktif dalam praktik..."
                  className="w-full p-2.5 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Catatan Guru (Internal / Tambahan)
                </label>
                <input
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Validasi &amp; Publikasi ke Portal Orang Tua
                </label>
                <select
                  value={form.publicationStatus}
                  onChange={(e) =>
                    setForm({ ...form, publicationStatus: e.target.value as PublicationStatus })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="draf">Simpan sebagai Draf (Belum Tampil di Portal)</option>
                  <option value="dipublikasikan">Validasi &amp; Publikasikan ke Portal Orang Tua</option>
                </select>
              </div>
            </div>
            <ModalFooter saving={saving} onCancel={() => setModalOpen(false)} />
          </form>
        </ModalShell>
      )}

      {/* Student Report Issuance Modal */}
      {reportModal && (
        <ModalShell
          title="Terbitkan Laporan Hasil Belajar (Rapor Semester)"
          onClose={() => setReportModal(false)}
        >
          <form onSubmit={handleIssueReport} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Lembaga *</label>
                <select
                  disabled={!isSuperAdmin}
                  value={reportForm.institutionId}
                  onChange={(e) => {
                    const inst = e.target.value as InstitutionId;
                    const firstStd = students.find((s) => s.institutionId === inst && s.status === 'aktif');
                    setReportForm({ ...reportForm, institutionId: inst, studentId: firstStd?.id || '' });
                  }}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm disabled:bg-slate-100"
                >
                  {INSTITUTION_LIST.map((i) => (
                    <option key={i.id} value={i.id}>{i.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Siswa *</label>
                <select
                  required
                  value={reportForm.studentId}
                  onChange={(e) => setReportForm({ ...reportForm, studentId: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="">-- Pilih Siswa --</option>
                  {students
                    .filter((s) => s.institutionId === reportForm.institutionId)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({s.className})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tahun Ajaran *</label>
                <select
                  required
                  value={reportForm.academicYearId}
                  onChange={(e) => setReportForm({ ...reportForm, academicYearId: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  {academicYears.map((ay) => (
                    <option key={ay.id} value={ay.id}>{ay.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Semester *</label>
                <select
                  value={reportForm.semester}
                  onChange={(e) =>
                    setReportForm({ ...reportForm, semester: e.target.value as 'Ganjil' | 'Genap' })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="Ganjil">Ganjil</option>
                  <option value="Genap">Genap</option>
                </select>
              </div>
            </div>

            {reportPreviewStats && (
              <div className="bg-teal-50/70 border border-teal-200 rounded-lg p-3.5 text-xs space-y-1">
                <p className="font-semibold text-teal-950">
                  Pratinjau Rapor · {reportPreviewStats.student.fullName}
                </p>
                <p className="text-teal-800">
                  Mapel Terpublikasi: <strong className="font-mono-tabular">{reportPreviewStats.subjectCount}</strong> ·{' '}
                  Rata-rata: <strong className="font-mono-tabular">{reportPreviewStats.averageScore}</strong> ·{' '}
                  Hafalan: <strong className="font-mono-tabular">{reportPreviewStats.tahfidzAyat} ayat</strong> ·{' '}
                  Prestasi: <strong className="font-mono-tabular">{reportPreviewStats.achievementCount}</strong>
                </p>
                {reportPreviewStats.subjectCount === 0 && (
                  <p className="text-red-700 font-medium pt-1">
                    Belum ada nilai terpublikasi pada semester ini. Publikasikan nilai terlebih dahulu agar rapor bisa diterbitkan.
                  </p>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Catatan Perkembangan Wali Kelas / Pembimbing
              </label>
              <textarea
                rows={3}
                value={reportForm.homeroomNotes}
                onChange={(e) => setReportForm({ ...reportForm, homeroomNotes: e.target.value })}
                placeholder="Tuliskan apresiasi, perkembangan akhlak, dan saran belajar untuk orang tua..."
                className="w-full p-2.5 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            <ModalFooter
              saving={savingReport}
              onCancel={() => setReportModal(false)}
              submitLabel="Terbitkan ke Portal Orang Tua"
            />
          </form>
        </ModalShell>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Data Nilai"
        message={`Hapus nilai ${deleteTarget?.subjectName} untuk siswa ${deleteTarget?.studentName}?`}
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
