import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  BookOpen,
  Plus,
  Search,
  Target,
  CheckCircle2,
  Clock,
  Pencil,
  Trash2,
  Eye,
  AlertCircle,
} from 'lucide-react';
import { useData } from '../contexts/DataContext';
import { useAuth } from '../contexts/AuthContext';
import { formatFirestoreErrorMessage } from '../firebase';
import {
  INSTITUTION_LIST,
  InstitutionId,
  Student,
  TahfidzActivityType,
  TahfidzQuality,
  TahfidzRecord,
  TahfidzTarget,
} from '../types';
import {
  QURAN_SURAHS,
  SURAH_MAP,
  computeStudentTahfidzSummary,
} from '../utils/quranData';
import {
  createDocument,
  deleteDocument,
  ensureInstitutionDocExists,
  generateDocId,
  recordActivityLog,
  syncStudentPortalProjection,
  updateDocument,
} from '../services/firestoreService';
import { formatDateId } from '../utils/exportUtils';
import { ConfirmModal } from '../components/ConfirmModal';
import { DataTablePagination } from '../components/DataTablePagination';
import { ModalFooter, ModalShell } from './MasterDataPage';

export type TahfidzTab = 'dashboard' | 'tracking' | 'target' | 'riwayat';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function TahfidzPage({ tab }: { tab: TahfidzTab }) {
  const { userProfile } = useAuth();
  const {
    institutions,
    academicYears,
    students,
    teachers,
    classes,
    subjects,
    grades,
    achievements,
    tahfidzRecords,
    tahfidzTargets,
    studentReports,
    parentAnnouncements,
    selectedInstitution,
    isSuperAdmin,
    canWriteTeaching,
    canManageMaster,
    showToast,
  } = useData();

  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'all' | TahfidzActivityType>('all');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    setPage(1);
  }, [tab]);

  // Student Detail Chronological Modal
  const [detailStudent, setDetailStudent] = useState<Student | null>(null);

  // Record Form Modal
  const [recordModal, setRecordModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState<TahfidzRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [recordForm, setRecordForm] = useState({
    institutionId: (selectedInstitution === 'all' ? 'sdit' : selectedInstitution) as InstitutionId,
    studentId: '',
    teacherId: '',
    depositDate: new Date().toISOString().slice(0, 10),
    surahNumber: 114,
    juz: 30,
    ayahStart: 1,
    ayahEnd: 6,
    activityType: 'ziyadah' as TahfidzActivityType,
    quality: 'Mumtaz' as TahfidzQuality,
    achievementStatus: 'tervalidasi' as 'tervalidasi' | 'perlu_ulang',
    notes: '',
  });

  // Target Form Modal
  const [targetModal, setTargetModal] = useState(false);
  const [editingTarget, setEditingTarget] = useState<TahfidzTarget | null>(null);
  const [targetForm, setTargetForm] = useState({
    institutionId: (selectedInstitution === 'all' ? 'sdit' : selectedInstitution) as InstitutionId,
    classId: 'all',
    targetName: '',
    targetJuzCount: 1,
    targetSurahCount: 37,
    targetAyatCount: 564,
    description: '',
  });

  const [deleteTarget, setDeleteTarget] = useState<{
    col: 'tahfidz_records' | 'tahfidz_targets';
    id: string;
    label: string;
    inst: InstitutionId;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const matchInst = (instId: string) =>
    selectedInstitution === 'all' || instId === selectedInstitution;

  const activeStudents = useMemo(
    () =>
      students
        .filter((s) => s.status === 'aktif' && matchInst(s.institutionId))
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [students, selectedInstitution]
  );

  // Per-student deduplicated progress
  const studentProgressList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeStudents
      .filter((s) => !q || s.fullName.toLowerCase().includes(q) || s.nis.toLowerCase().includes(q))
      .map((s) => ({
        student: s,
        summary: computeStudentTahfidzSummary(
          s.id,
          s.institutionId,
          s.classId,
          tahfidzRecords,
          tahfidzTargets
        ),
      }));
  }, [activeStudents, tahfidzRecords, tahfidzTargets, search]);

  const dashboardStats = useMemo(() => {
    const total = studentProgressList.length;
    const reached = studentProgressList.filter((x) => x.summary.reachedTarget).length;
    const notReached = total - reached;
    const avgPct =
      total > 0
        ? Math.round(
            studentProgressList.reduce((acc, x) => acc + x.summary.targetProgressPct, 0) / total
          )
        : 0;

    const topStudents = [...studentProgressList]
      .sort((a, b) => b.summary.uniqueAyahs - a.summary.uniqueAyahs)
      .slice(0, 6);

    const needsSupport = studentProgressList
      .filter((x) => !x.summary.lastDepositDate || x.summary.targetProgressPct < 30)
      .slice(0, 8);

    const year = String(new Date().getFullYear());
    const monthlyChart = SHORT_MONTHS.map((label, idx) => {
      const m = String(idx + 1).padStart(2, '0');
      const recs = tahfidzRecords.filter(
        (r) =>
          matchInst(r.institutionId) &&
          r.achievementStatus === 'tervalidasi' &&
          r.depositDate?.startsWith(`${year}-${m}`)
      );
      return {
        bulan: label,
        AyatZiyadah: recs
          .filter((r) => r.activityType !== 'murajaah')
          .reduce((a, r) => a + r.ayahCount, 0),
        SesiMurajaah: recs.filter((r) => r.activityType === 'murajaah').length,
      };
    });

    return { total, reached, notReached, avgPct, topStudents, needsSupport, monthlyChart };
  }, [studentProgressList, tahfidzRecords, selectedInstitution]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tahfidzRecords
      .filter((r) => {
        if (!matchInst(r.institutionId)) return false;
        if (filterType !== 'all' && r.activityType !== filterType) return false;
        if (
          q &&
          !(r.studentName || '').toLowerCase().includes(q) &&
          !r.surahName.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.depositDate.localeCompare(a.depositDate));
  }, [tahfidzRecords, selectedInstitution, filterType, search]);

  const filteredTargets = useMemo(
    () => tahfidzTargets.filter((t) => matchInst(t.institutionId)),
    [tahfidzTargets, selectedInstitution]
  );

  const openNewRecord = (presetStudent?: Student) => {
    const defInst: InstitutionId =
      presetStudent?.institutionId || (selectedInstitution === 'all' ? 'sdit' : selectedInstitution);
    const firstStd =
      presetStudent || students.find((s) => s.institutionId === defInst && s.status === 'aktif');
    const firstTch = teachers.find((t) => t.institutionId === defInst && t.status === 'aktif');
    setEditingRecord(null);
    setRecordForm({
      institutionId: defInst,
      studentId: firstStd?.id || '',
      teacherId: firstTch?.id || '',
      depositDate: new Date().toISOString().slice(0, 10),
      surahNumber: 114,
      juz: 30,
      ayahStart: 1,
      ayahEnd: 6,
      activityType: 'ziyadah',
      quality: 'Mumtaz',
      achievementStatus: 'tervalidasi',
      notes: '',
    });
    setRecordModal(true);
  };

  const openEditRecord = (r: TahfidzRecord) => {
    setEditingRecord(r);
    setRecordForm({
      institutionId: r.institutionId,
      studentId: r.studentId,
      teacherId: r.teacherId || '',
      depositDate: r.depositDate,
      surahNumber: r.surahNumber,
      juz: r.juz,
      ayahStart: r.ayahStart,
      ayahEnd: r.ayahEnd,
      activityType: r.activityType,
      quality: r.quality,
      achievementStatus: r.achievementStatus,
      notes: r.notes || '',
    });
    setRecordModal(true);
  };

  const saveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    const surah = SURAH_MAP[recordForm.surahNumber];
    if (!surah) return;
    if (
      recordForm.ayahStart < 1 ||
      recordForm.ayahEnd < recordForm.ayahStart ||
      recordForm.ayahEnd > surah.ayahCount
    ) {
      showToast(
        'error',
        'Rentang Ayat Tidak Valid',
        `Surah ${surah.name} memiliki 1 sampai ${surah.ayahCount} ayat.`
      );
      return;
    }

    setSaving(true);
    try {
      const student = students.find((s) => s.id === recordForm.studentId);
      const teacher = teachers.find((t) => t.id === recordForm.teacherId);
      const ayahCount = recordForm.ayahEnd - recordForm.ayahStart + 1;
      const payload = {
        institutionId: recordForm.institutionId,
        studentId: recordForm.studentId,
        studentName: student?.fullName || editingRecord?.studentName || '',
        classId: student?.classId || editingRecord?.classId || '',
        className: student?.className || editingRecord?.className || '',
        teacherId: recordForm.teacherId || '',
        teacherName: teacher?.fullName || userProfile.displayName,
        depositDate: recordForm.depositDate,
        juz: Number(recordForm.juz),
        surahNumber: Number(recordForm.surahNumber),
        surahName: surah.name,
        ayahStart: Number(recordForm.ayahStart),
        ayahEnd: Number(recordForm.ayahEnd),
        ayahCount,
        activityType: recordForm.activityType,
        quality: recordForm.quality,
        achievementStatus: recordForm.achievementStatus,
        notes: recordForm.notes.trim(),
      };

      const inst = institutions.find((i) => i.id === payload.institutionId);
      if (editingRecord) {
        const { institutionId: _i, ...updatable } = payload;
        await updateDocument('tahfidz_records', editingRecord.id, updatable);
        const updatedRec: TahfidzRecord = { ...editingRecord, ...updatable };
        if (student) {
          await syncStudentPortalProjection({
            student,
            institution: inst,
            academicYears,
            classes,
            subjects,
            grades,
            achievements,
            tahfidzRecords: tahfidzRecords.map((r) => (r.id === editingRecord.id ? updatedRec : r)),
            tahfidzTargets,
            studentReports,
            parentAnnouncements,
            actorUid: userProfile.uid,
          });
        }
        showToast('success', 'Setoran Tahfidz Diperbarui', `${payload.studentName} · ${surah.name}`);
      } else {
        const id = generateDocId('thf');
        await createDocument('tahfidz_records', id, { ...payload, createdBy: userProfile.uid });
        const createdRec: TahfidzRecord = { id, ...payload, createdBy: userProfile.uid };
        if (student) {
          await syncStudentPortalProjection({
            student,
            institution: inst,
            academicYears,
            classes,
            subjects,
            grades,
            achievements,
            tahfidzRecords: [...tahfidzRecords, createdRec],
            tahfidzTargets,
            studentReports,
            parentAnnouncements,
            actorUid: userProfile.uid,
          });
        }
        await recordActivityLog({
          institutionId: payload.institutionId,
          userId: userProfile.uid,
          userName: userProfile.displayName,
          userRole: userProfile.role,
          action: 'CREATE',
          module: 'Tahfidz Al-Qur\'an',
          targetId: id,
          description: `Input setoran ${payload.activityType} ${payload.studentName} (${surah.name}: ${payload.ayahStart}-${payload.ayahEnd})`,
        });
        showToast('success', 'Setoran Hafalan Tersimpan', `${payload.studentName} · ${surah.name} (${ayahCount} ayat)`);
      }
      setRecordModal(false);
    } catch (err) {
      showToast('error', 'Gagal Menyimpan Setoran', formatFirestoreErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const saveTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    setSaving(true);
    try {
      const cls = classes.find((c) => c.id === targetForm.classId);
      const payload = {
        institutionId: targetForm.institutionId,
        classId: targetForm.classId,
        className: targetForm.classId === 'all' ? 'Semua Kelas' : cls?.name || '',
        targetName: targetForm.targetName.trim(),
        targetJuzCount: Number(targetForm.targetJuzCount) || 0,
        targetSurahCount: Number(targetForm.targetSurahCount) || 0,
        targetAyatCount: Number(targetForm.targetAyatCount) || 1,
        description: targetForm.description.trim(),
      };
      if (editingTarget) {
        const { institutionId: _i, ...updatable } = payload;
        await updateDocument('tahfidz_targets', editingTarget.id, updatable);
        showToast('success', 'Target Tahfidz Diperbarui');
      } else {
        if (userProfile.role === 'super_admin') {
          await ensureInstitutionDocExists(payload.institutionId);
        }
        const id = generateDocId('tgt');
        await createDocument('tahfidz_targets', id, payload);
        showToast('success', 'Target Tahfidz Ditambahkan');
      }
      setTargetModal(false);
    } catch (err) {
      showToast('error', 'Gagal Menyimpan Target', formatFirestoreErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !userProfile) return;
    setDeleting(true);
    try {
      const removedRec =
        deleteTarget.col === 'tahfidz_records'
          ? tahfidzRecords.find((r) => r.id === deleteTarget.id)
          : undefined;
      await deleteDocument(deleteTarget.col, deleteTarget.id);
      if (removedRec) {
        const st = students.find((s) => s.id === removedRec.studentId);
        if (st) {
          await syncStudentPortalProjection({
            student: st,
            institution: institutions.find((i) => i.id === st.institutionId),
            academicYears,
            classes,
            subjects,
            grades,
            achievements,
            tahfidzRecords: tahfidzRecords.filter((r) => r.id !== removedRec.id),
            tahfidzTargets,
            studentReports,
            parentAnnouncements,
            actorUid: userProfile.uid,
          });
        }
      }
      await recordActivityLog({
        institutionId: deleteTarget.inst,
        userId: userProfile.uid,
        userName: userProfile.displayName,
        userRole: userProfile.role,
        action: 'DELETE',
        module: 'Tahfidz',
        targetId: deleteTarget.id,
        description: `Menghapus ${deleteTarget.label}`,
      });
      showToast('success', 'Data Dihapus');
      setDeleteTarget(null);
    } catch (err) {
      showToast('error', 'Gagal Menghapus Data', formatFirestoreErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const currentSurahInfo = SURAH_MAP[recordForm.surahNumber] || QURAN_SURAHS[0];

  const paginatedList = useMemo(() => {
    const list = tab === 'tracking' ? studentProgressList : filteredRecords;
    const start = (page - 1) * pageSize;
    return list.slice(start, start + pageSize);
  }, [tab, studentProgressList, filteredRecords, page]);

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 font-display">
            {tab === 'dashboard'
              ? "Dashboard Tahfidz Al-Qur'an"
              : tab === 'tracking'
              ? 'Tracking Progres Hafalan Siswa'
              : tab === 'target'
              ? 'Target Hafalan per Lembaga & Kelas'
              : 'Riwayat Setoran & Murajaah'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Perhitungan progres menggunakan ayat unik tervalidasi tanpa penghitungan ganda.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canManageMaster && tab === 'target' && (
            <button
              type="button"
              onClick={() => {
                setEditingTarget(null);
                setTargetForm({
                  institutionId: selectedInstitution === 'all' ? 'sdit' : selectedInstitution,
                  classId: 'all',
                  targetName: '',
                  targetJuzCount: 1,
                  targetSurahCount: 37,
                  targetAyatCount: 564,
                  description: '',
                });
                setTargetModal(true);
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Tambah Target Hafalan
            </button>
          )}
          {canWriteTeaching && tab !== 'target' && (
            <button
              type="button"
              onClick={() => openNewRecord()}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Input Setoran Hafalan
            </button>
          )}
        </div>
      </div>

      {/* Dashboard View */}
      {tab === 'dashboard' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4.5">
              <p className="text-xs text-slate-500">Peserta Program Tahfidz</p>
              <p className="text-2xl font-bold text-slate-900 mt-1 font-mono-tabular">
                {dashboardStats.total}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">Siswa aktif</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4.5">
              <p className="text-xs text-slate-500">Mencapai Target</p>
              <p className="text-2xl font-bold text-teal-700 mt-1 font-mono-tabular">
                {dashboardStats.reached}
              </p>
              <p className="text-[11px] text-teal-700 mt-1">Memenuhi target jenjang</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4.5">
              <p className="text-xs text-slate-500">Belum Mencapai Target</p>
              <p className="text-2xl font-bold text-[#C8922B] mt-1 font-mono-tabular">
                {dashboardStats.notReached}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">Dalam proses pembinaan</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4.5">
              <p className="text-xs text-slate-500">Rata-rata Progres Target</p>
              <p className="text-2xl font-bold text-slate-900 mt-1 font-mono-tabular">
                {dashboardStats.avgPct}%
              </p>
              <p className="text-[11px] text-slate-400 mt-1">Berdasarkan ayat unik</p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              Grafik Perkembangan Hafalan Bulanan
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dashboardStats.monthlyChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="bulan" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="AyatZiyadah" name="Ayat Baru (Ziyadah/Tasmi')" fill="#0D9488" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="SesiMurajaah" name="Sesi Murajaah" fill="#C8922B" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Top Hafalan */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-teal-700" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Siswa dengan Progres Hafalan Tertinggi
                </h3>
              </div>
              <div className="divide-y divide-slate-100">
                {dashboardStats.topStudents.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500 text-center">Belum ada data siswa.</p>
                ) : (
                  dashboardStats.topStudents.map(({ student, summary }) => (
                    <div key={student.id} className="px-5 py-3 flex items-center justify-between gap-3">
                      <div>
                        <button
                          type="button"
                          onClick={() => setDetailStudent(student)}
                          className="text-sm font-semibold text-slate-900 hover:text-teal-700 cursor-pointer text-left"
                        >
                          {student.fullName}
                        </button>
                        <p className="text-xs text-slate-500">
                          {student.institutionId.toUpperCase()} · {student.className}
                        </p>
                      </div>
                      <div className="text-right font-mono-tabular text-xs">
                        <p className="font-bold text-teal-700">{summary.uniqueAyahs} ayat</p>
                        <p className="text-slate-500">
                          {summary.juzEquivalent} Juz · {summary.completedSurahsCount} Surah
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Needs Support */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-[#C8922B]" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Siswa Membutuhkan Pendampingan / Belum Setor
                </h3>
              </div>
              <div className="divide-y divide-slate-100">
                {dashboardStats.needsSupport.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500 text-center">
                    Seluruh siswa aktif telah menunjukkan progres hafalan yang baik.
                  </p>
                ) : (
                  dashboardStats.needsSupport.map(({ student, summary }) => (
                    <div key={student.id} className="px-5 py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{student.fullName}</p>
                        <p className="text-xs text-slate-500">
                          {student.institutionId.toUpperCase()} · {student.className} ·{' '}
                          {summary.lastDepositDate
                            ? `Terakhir ${formatDateId(summary.lastDepositDate)}`
                            : 'Belum pernah setor'}
                        </p>
                      </div>
                      {canWriteTeaching && (
                        <button
                          type="button"
                          onClick={() => openNewRecord(student)}
                          className="px-2.5 py-1.5 rounded-md border border-teal-700 text-teal-700 text-xs font-medium hover:bg-teal-50 cursor-pointer shrink-0"
                        >
                          Input Setoran
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Tracking Table per Student */}
      {tab === 'tracking' && (
        <>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari nama atau NIS siswa..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 text-xs sm:text-sm"
              />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Siswa</th>
                    <th className="py-3 px-4">Lembaga &amp; Kelas</th>
                    <th className="py-3 px-4 text-right">Ayat Unik</th>
                    <th className="py-3 px-4 text-right">Surah / Juz</th>
                    <th className="py-3 px-4 text-right">Murajaah</th>
                    <th className="py-3 px-4">Progres Target</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(paginatedList as typeof studentProgressList).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                        Belum ada data siswa aktif.
                      </td>
                    </tr>
                  ) : (
                    (paginatedList as typeof studentProgressList).map(({ student, summary }) => (
                      <tr key={student.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          {student.fullName}
                          <span className="block text-[11px] font-mono-tabular font-normal text-slate-400">
                            NIS {student.nis}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700">
                          <span className="font-semibold text-teal-800">
                            {student.institutionId.toUpperCase()}
                          </span>{' '}
                          · {student.className}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-slate-900">
                          {summary.uniqueAyahs}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-xs text-slate-700">
                          {summary.completedSurahsCount} Surah · {summary.juzEquivalent} Juz
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-xs text-slate-600">
                          {summary.murajaahSessions}x
                        </td>
                        <td className="py-3 px-4 min-w-[190px]">
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span
                              className={`inline-flex items-center gap-1 font-semibold ${
                                summary.reachedTarget ? 'text-teal-700' : 'text-slate-600'
                              }`}
                            >
                              {summary.reachedTarget ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-teal-700" />
                              ) : (
                                <Clock className="w-3.5 h-3.5 text-[#C8922B]" />
                              )}
                              {summary.target
                                ? summary.reachedTarget
                                  ? 'Tercapai'
                                  : 'Belum Tercapai'
                                : 'Tanpa Target'}
                            </span>
                            <span className="font-mono-tabular text-slate-500">
                              {summary.targetProgressPct}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                summary.reachedTarget ? 'bg-teal-600' : 'bg-[#C8922B]'
                              }`}
                              style={{ width: `${summary.targetProgressPct}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                          <button
                            type="button"
                            onClick={() => setDetailStudent(student)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Detail
                          </button>
                          {canWriteTeaching && (
                            <button
                              type="button"
                              onClick={() => openNewRecord(student)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Setor
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <DataTablePagination
              totalItems={studentProgressList.length}
              pageSize={pageSize}
              currentPage={page}
              onPageChange={setPage}
            />
          </div>
        </>
      )}

      {/* Targets View */}
      {tab === 'target' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredTargets.length === 0 ? (
            <div className="md:col-span-2 lg:col-span-3 bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              Belum ada target tahfidz ditetapkan.
            </div>
          ) : (
            filteredTargets.map((tg) => (
              <div key={tg.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-teal-700">
                      {tg.institutionId.toUpperCase()} · {tg.className || 'Semua Kelas'}
                    </p>
                    <h3 className="text-base font-bold text-slate-900 mt-0.5">{tg.targetName}</h3>
                  </div>
                  <Target className="w-5 h-5 text-[#C8922B] shrink-0" />
                </div>
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs">
                  <div>
                    <p className="text-slate-400">Target Ayat</p>
                    <p className="font-mono-tabular font-bold text-slate-900">{tg.targetAyatCount}</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Target Surah</p>
                    <p className="font-mono-tabular font-bold text-slate-900">{tg.targetSurahCount || '-'}</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Target Juz</p>
                    <p className="font-mono-tabular font-bold text-slate-900">{tg.targetJuzCount || '-'}</p>
                  </div>
                </div>
                {tg.description && <p className="text-xs text-slate-500">{tg.description}</p>}
                {canManageMaster && (
                  <div className="flex justify-end gap-1 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTarget(tg);
                        setTargetForm({
                          institutionId: tg.institutionId,
                          classId: tg.classId || 'all',
                          targetName: tg.targetName,
                          targetJuzCount: tg.targetJuzCount || 1,
                          targetSurahCount: tg.targetSurahCount || 1,
                          targetAyatCount: tg.targetAyatCount,
                          description: tg.description || '',
                        });
                        setTargetModal(true);
                      }}
                      className="p-1.5 rounded-md text-slate-500 hover:text-teal-700 hover:bg-teal-50 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteTarget({
                          col: 'tahfidz_targets',
                          id: tg.id,
                          label: tg.targetName,
                          inst: tg.institutionId,
                        })
                      }
                      className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Riwayat Setoran View */}
      {tab === 'riwayat' && (
        <>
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
                placeholder="Cari siswa atau nama surah..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 text-xs sm:text-sm"
              />
            </div>
            <select
              value={filterType}
              onChange={(e) => {
                setFilterType(e.target.value as 'all' | TahfidzActivityType);
                setPage(1);
              }}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700"
            >
              <option value="all">Semua Jenis Kegiatan</option>
              <option value="ziyadah">Ziyadah (Hafalan Baru)</option>
              <option value="murajaah">Murajaah (Mengulang)</option>
              <option value="tasmi">Tasmi&apos;</option>
            </select>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Tanggal</th>
                    <th className="py-3 px-4">Siswa</th>
                    <th className="py-3 px-4">Surah &amp; Ayat</th>
                    <th className="py-3 px-4">Jenis</th>
                    <th className="py-3 px-4">Predikat &amp; Status</th>
                    <th className="py-3 px-4">Pembimbing</th>
                    {canWriteTeaching && <th className="py-3 px-4 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(paginatedList as TahfidzRecord[]).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                        Belum ada riwayat setoran hafalan.
                      </td>
                    </tr>
                  ) : (
                    (paginatedList as TahfidzRecord[]).map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono-tabular text-xs text-slate-600">
                          {formatDateId(r.depositDate)}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-semibold text-slate-900">{r.studentName}</span>
                          <span className="block text-[11px] text-slate-500">
                            {r.institutionId.toUpperCase()} · {r.className}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-800">
                          <span className="font-semibold">{r.surahName}</span> : Ayat{' '}
                          <span className="font-mono-tabular">
                            {r.ayahStart}–{r.ayahEnd}
                          </span>{' '}
                          ({r.ayahCount} ayat · Juz {r.juz})
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-teal-800 capitalize">
                          {r.activityType === 'tasmi' ? "Tasmi'" : r.activityType}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <span className="font-semibold text-slate-800">{r.quality}</span>
                          <span
                            className={`block ${
                              r.achievementStatus === 'tervalidasi' ? 'text-teal-700' : 'text-red-600'
                            }`}
                          >
                            {r.achievementStatus === 'tervalidasi' ? 'Tervalidasi' : 'Perlu Ulang'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">{r.teacherName || '-'}</td>
                        {canWriteTeaching && (
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditRecord(r)}
                              className="p-1.5 rounded-md text-slate-500 hover:text-teal-700 hover:bg-teal-50 cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  col: 'tahfidz_records',
                                  id: r.id,
                                  label: `setoran ${r.studentName} (${r.surahName})`,
                                  inst: r.institutionId,
                                })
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
            </div>
            <DataTablePagination
              totalItems={filteredRecords.length}
              pageSize={pageSize}
              currentPage={page}
              onPageChange={setPage}
            />
          </div>
        </>
      )}

      {/* Chronological Student Tahfidz Detail Modal */}
      {detailStudent && (
        <ModalShell
          title={`Detail Riwayat Hafalan · ${detailStudent.fullName}`}
          onClose={() => setDetailStudent(null)}
          maxWidth="max-w-2xl"
        >
          {(() => {
            const summary = computeStudentTahfidzSummary(
              detailStudent.id,
              detailStudent.institutionId,
              detailStudent.classId,
              tahfidzRecords,
              tahfidzTargets
            );
            const recs = tahfidzRecords
              .filter((r) => r.studentId === detailStudent.id)
              .sort((a, b) => b.depositDate.localeCompare(a.depositDate));

            return (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs">
                  <div>
                    <p className="text-slate-500">Ayat Unik</p>
                    <p className="font-mono-tabular font-bold text-base text-teal-700">
                      {summary.uniqueAyahs}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Surah Tuntas</p>
                    <p className="font-mono-tabular font-bold text-base text-slate-900">
                      {summary.completedSurahsCount}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Estimasi Juz</p>
                    <p className="font-mono-tabular font-bold text-base text-slate-900">
                      {summary.juzEquivalent}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Status Target</p>
                    <p className="font-bold text-sm text-teal-800">
                      {summary.reachedTarget ? 'Tercapai' : `${summary.targetProgressPct}%`}
                    </p>
                  </div>
                </div>

                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {recs.length === 0 ? (
                    <p className="p-6 text-center text-sm text-slate-500">
                      Belum ada riwayat setoran untuk siswa ini.
                    </p>
                  ) : (
                    recs.map((rec) => (
                      <div key={rec.id} className="p-3.5 flex items-start justify-between gap-3 text-xs">
                        <div>
                          <p className="font-semibold text-slate-900">
                            {rec.surahName} ({rec.ayahStart}–{rec.ayahEnd}) ·{' '}
                            <span className="text-teal-700 capitalize">{rec.activityType}</span>
                          </p>
                          <p className="text-slate-500 mt-0.5">
                            {formatDateId(rec.depositDate)} · Pembimbing: {rec.teacherName || '-'}
                          </p>
                          {rec.notes && <p className="text-slate-600 mt-1 italic">{rec.notes}</p>}
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-semibold text-slate-800">{rec.quality}</span>
                          <span
                            className={`block ${
                              rec.achievementStatus === 'tervalidasi' ? 'text-teal-700' : 'text-red-600'
                            }`}
                          >
                            {rec.achievementStatus === 'tervalidasi' ? 'Tervalidasi' : 'Perlu Ulang'}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })()}
        </ModalShell>
      )}

      {/* Input Setoran Modal */}
      {recordModal && (
        <ModalShell
          title={editingRecord ? 'Edit Setoran Hafalan' : 'Input Setoran Hafalan Al-Qur\'an'}
          onClose={() => setRecordModal(false)}
        >
          <form onSubmit={saveRecord} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Lembaga *</label>
                <select
                  disabled={Boolean(editingRecord) || !isSuperAdmin}
                  value={recordForm.institutionId}
                  onChange={(e) => {
                    const inst = e.target.value as InstitutionId;
                    const first = students.find((s) => s.institutionId === inst && s.status === 'aktif');
                    const firstT = teachers.find((t) => t.institutionId === inst && t.status === 'aktif');
                    setRecordForm({
                      ...recordForm,
                      institutionId: inst,
                      studentId: first?.id || '',
                      teacherId: firstT?.id || '',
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
                  value={recordForm.studentId}
                  onChange={(e) => setRecordForm({ ...recordForm, studentId: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="">-- Pilih Siswa --</option>
                  {students
                    .filter((s) => s.institutionId === recordForm.institutionId && s.status === 'aktif')
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({s.className})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Guru Pembimbing</label>
                <select
                  value={recordForm.teacherId}
                  onChange={(e) => setRecordForm({ ...recordForm, teacherId: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="">{userProfile?.displayName} (Akun Aktif)</option>
                  {teachers
                    .filter((t) => t.institutionId === recordForm.institutionId)
                    .map((t) => (
                      <option key={t.id} value={t.id}>{t.fullName}</option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Setoran *</label>
                <input
                  type="date"
                  required
                  value={recordForm.depositDate}
                  onChange={(e) => setRecordForm({ ...recordForm, depositDate: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Surah *</label>
                <select
                  value={recordForm.surahNumber}
                  onChange={(e) => {
                    const num = Number(e.target.value);
                    const info = SURAH_MAP[num];
                    setRecordForm({
                      ...recordForm,
                      surahNumber: num,
                      juz: info?.defaultJuz || 30,
                      ayahStart: 1,
                      ayahEnd: Math.min(10, info?.ayahCount || 1),
                    });
                  }}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  {QURAN_SURAHS.map((s) => (
                    <option key={s.number} value={s.number}>
                      {s.number}. {s.name} ({s.ayahCount} ayat)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Juz (1–30) *</label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  required
                  value={recordForm.juz}
                  onChange={(e) => setRecordForm({ ...recordForm, juz: Number(e.target.value) })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ayat Mulai *</label>
                <input
                  type="number"
                  min={1}
                  max={currentSurahInfo.ayahCount}
                  required
                  value={recordForm.ayahStart}
                  onChange={(e) => setRecordForm({ ...recordForm, ayahStart: Number(e.target.value) })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ayat Akhir (maks {currentSurahInfo.ayahCount}) *
                </label>
                <input
                  type="number"
                  min={recordForm.ayahStart}
                  max={currentSurahInfo.ayahCount}
                  required
                  value={recordForm.ayahEnd}
                  onChange={(e) => setRecordForm({ ...recordForm, ayahEnd: Number(e.target.value) })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Jenis Kegiatan *</label>
                <select
                  value={recordForm.activityType}
                  onChange={(e) =>
                    setRecordForm({ ...recordForm, activityType: e.target.value as TahfidzActivityType })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="ziyadah">Ziyadah (Hafalan Baru)</option>
                  <option value="murajaah">Murajaah (Mengulang)</option>
                  <option value="tasmi">Tasmi&apos; (Ujian Hafalan)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Predikat / Kualitas *</label>
                <select
                  value={recordForm.quality}
                  onChange={(e) =>
                    setRecordForm({ ...recordForm, quality: e.target.value as TahfidzQuality })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="Mumtaz">Mumtaz (Sangat Baik)</option>
                  <option value="Jayyid Jiddan">Jayyid Jiddan (Baik Sekali)</option>
                  <option value="Jayyid">Jayyid (Baik)</option>
                  <option value="Maqbul">Maqbul (Cukup)</option>
                  <option value="Perlu Pembinaan">Perlu Pembinaan</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Status Capaian *</label>
                <select
                  value={recordForm.achievementStatus}
                  onChange={(e) =>
                    setRecordForm({
                      ...recordForm,
                      achievementStatus: e.target.value as 'tervalidasi' | 'perlu_ulang',
                    })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="tervalidasi">Tervalidasi (Dihitung ke Progres Hafalan)</option>
                  <option value="perlu_ulang">Perlu Ulang (Belum Masuk Hitungan Progres)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan Guru</label>
                <textarea
                  rows={2}
                  value={recordForm.notes}
                  onChange={(e) => setRecordForm({ ...recordForm, notes: e.target.value })}
                  className="w-full p-2.5 rounded-lg border border-slate-200 text-sm"
                />
              </div>
            </div>
            <ModalFooter saving={saving} onCancel={() => setRecordModal(false)} />
          </form>
        </ModalShell>
      )}

      {/* Target Modal */}
      {targetModal && (
        <ModalShell
          title={editingTarget ? 'Edit Target Hafalan' : 'Buat Target Hafalan Baru'}
          onClose={() => setTargetModal(false)}
        >
          <form onSubmit={saveTarget} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Lembaga *</label>
                <select
                  disabled={Boolean(editingTarget) || !isSuperAdmin}
                  value={targetForm.institutionId}
                  onChange={(e) =>
                    setTargetForm({ ...targetForm, institutionId: e.target.value as InstitutionId, classId: 'all' })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm disabled:bg-slate-100"
                >
                  {INSTITUTION_LIST.map((i) => (
                    <option key={i.id} value={i.id}>{i.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Berlaku Untuk Kelas</label>
                <select
                  value={targetForm.classId}
                  onChange={(e) => setTargetForm({ ...targetForm, classId: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="all">Semua Kelas di Lembaga Ini</option>
                  {classes
                    .filter((c) => c.institutionId === targetForm.institutionId)
                    .map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Target *</label>
                <input
                  required
                  value={targetForm.targetName}
                  onChange={(e) => setTargetForm({ ...targetForm, targetName: e.target.value })}
                  placeholder="cth. Target Juz 30 Semester Ganjil"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Target Jumlah Ayat *</label>
                <input
                  type="number"
                  min={1}
                  max={6236}
                  required
                  value={targetForm.targetAyatCount}
                  onChange={(e) => setTargetForm({ ...targetForm, targetAyatCount: Number(e.target.value) })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Target Jumlah Surah</label>
                <input
                  type="number"
                  min={0}
                  max={114}
                  value={targetForm.targetSurahCount}
                  onChange={(e) => setTargetForm({ ...targetForm, targetSurahCount: Number(e.target.value) })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Target Juz (Opsional)</label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={30}
                  value={targetForm.targetJuzCount}
                  onChange={(e) => setTargetForm({ ...targetForm, targetJuzCount: Number(e.target.value) })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Keterangan</label>
                <input
                  value={targetForm.description}
                  onChange={(e) => setTargetForm({ ...targetForm, description: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
            </div>
            <ModalFooter saving={saving} onCancel={() => setTargetModal(false)} />
          </form>
        </ModalShell>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Konfirmasi Penghapusan"
        message={`Hapus ${deleteTarget?.label}?`}
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
