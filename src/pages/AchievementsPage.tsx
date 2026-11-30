import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  Award,
  Medal,
  Plus,
  Search,
  Pencil,
  Trash2,
  Eye,
  Upload,
  Trophy,
  Globe,
  MessageCircle,
} from 'lucide-react';
import { useData } from '../contexts/DataContext';
import { useAuth } from '../contexts/AuthContext';
import { formatFirestoreErrorMessage } from '../firebase';
import {
  Achievement,
  AchievementLevel,
  AchievementRank,
  INSTITUTION_LIST,
  InstitutionId,
  LEVEL_LABELS,
  PublicationStatus,
  RANK_LABELS,
} from '../types';
import {
  createDocument,
  deleteDocument,
  generateDocId,
  recordActivityLog,
  syncStudentPortalProjection,
  updateDocument,
  uploadAttachment,
} from '../services/firestoreService';
import { processUploadFile } from '../utils/fileUpload';
import { formatDateId } from '../utils/exportUtils';
import { ConfirmModal } from '../components/ConfirmModal';
import { AttachmentViewerModal } from '../components/AttachmentViewerModal';
import { ModalFooter, ModalShell } from './MasterDataPage';

export type PrestasiTab = 'dashboard' | 'data' | 'riwayat';

const CHART_COLORS = ['#0D9488', '#C8922B', '#0F766E', '#475569', '#0284C7', '#D97706'];

export function AchievementsPage({ tab }: { tab: PrestasiTab }) {
  const { userProfile } = useAuth();
  const {
    institutions,
    academicYears,
    classes,
    subjects,
    achievements,
    students,
    grades,
    tahfidzRecords,
    tahfidzTargets,
    studentReports,
    parentAnnouncements,
    selectedInstitution,
    isSuperAdmin,
    canWriteTeaching,
    showToast,
  } = useData();

  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterLevel, setFilterLevel] = useState('all');
  const [filterYear, setFilterYear] = useState('all');
  const [selectedStudentId, setSelectedStudentId] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Achievement | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);

  const [viewAttachmentId, setViewAttachmentId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Achievement | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    institutionId: (selectedInstitution === 'all' ? 'sdit' : selectedInstitution) as InstitutionId,
    studentId: '',
    activityName: '',
    category: 'Tahfidz',
    level: 'kabupaten' as AchievementLevel,
    rank: 'juara_1' as AchievementRank,
    eventDate: new Date().toISOString().slice(0, 10),
    organizer: '',
    notes: '',
    attachmentUrl: '',
    publicationStatus: 'dipublikasikan' as PublicationStatus,
  });

  const matchInst = (instId: string) =>
    selectedInstitution === 'all' || instId === selectedInstitution;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return achievements
      .filter((a) => {
        if (!matchInst(a.institutionId)) return false;
        if (filterCategory !== 'all' && a.category !== filterCategory) return false;
        if (filterLevel !== 'all' && a.level !== filterLevel) return false;
        if (filterYear !== 'all' && !a.eventDate.startsWith(filterYear)) return false;
        if (
          q &&
          !(a.studentName || '').toLowerCase().includes(q) &&
          !a.activityName.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.eventDate.localeCompare(a.eventDate));
  }, [achievements, selectedInstitution, filterCategory, filterLevel, filterYear, search]);

  const categories = useMemo(
    () => Array.from(new Set(['Tahfidz', 'Akademik', 'Seni & Kaligrafi', 'Olahraga', 'Bahasa', 'Lainnya', ...achievements.map((a) => a.category)])),
    [achievements]
  );

  const years = useMemo(
    () => Array.from(new Set(achievements.map((a) => a.eventDate.slice(0, 4)).filter(Boolean))).sort().reverse(),
    [achievements]
  );

  // Dashboard visual stats
  const stats = useMemo(() => {
    const j1 = filtered.filter((a) => a.rank === 'juara_1').length;
    const j2 = filtered.filter((a) => a.rank === 'juara_2').length;
    const j3 = filtered.filter((a) => a.rank === 'juara_3').length;

    const byInst = INSTITUTION_LIST.filter((i) => matchInst(i.id)).map((i) => ({
      name: i.code,
      Jumlah: filtered.filter((a) => a.institutionId === i.id).length,
    }));

    const catCounts = new Map<string, number>();
    const levelCounts = new Map<string, number>();
    const studentCounts = new Map<string, { name: string; inst: string; count: number }>();

    for (const a of filtered) {
      catCounts.set(a.category, (catCounts.get(a.category) || 0) + 1);
      levelCounts.set(LEVEL_LABELS[a.level], (levelCounts.get(LEVEL_LABELS[a.level]) || 0) + 1);
      const cur = studentCounts.get(a.studentId) || {
        name: a.studentName || a.studentId,
        inst: a.institutionId.toUpperCase(),
        count: 0,
      };
      cur.count += 1;
      studentCounts.set(a.studentId, cur);
    }

    const byCat = Array.from(catCounts.entries()).map(([name, value]) => ({ name, value }));
    const byLevel = Array.from(levelCounts.entries()).map(([name, Jumlah]) => ({ name, Jumlah }));
    const topStudents = Array.from(studentCounts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    return { total: filtered.length, j1, j2, j3, byInst, byCat, byLevel, topStudents };
  }, [filtered, selectedInstitution]);

  const openNew = () => {
    const defInst: InstitutionId = selectedInstitution === 'all' ? 'sdit' : selectedInstitution;
    const firstStd = students.find((s) => s.institutionId === defInst && s.status === 'aktif');
    setEditing(null);
    setUploadFile(null);
    setForm({
      institutionId: defInst,
      studentId: firstStd?.id || '',
      activityName: '',
      category: 'Tahfidz',
      level: 'kabupaten',
      rank: 'juara_1',
      eventDate: new Date().toISOString().slice(0, 10),
      organizer: '',
      notes: '',
      attachmentUrl: '',
      publicationStatus: 'dipublikasikan',
    });
    setModalOpen(true);
  };

  const openEdit = (a: Achievement) => {
    setEditing(a);
    setUploadFile(null);
    setForm({
      institutionId: a.institutionId,
      studentId: a.studentId,
      activityName: a.activityName,
      category: a.category,
      level: a.level,
      rank: a.rank,
      eventDate: a.eventDate,
      organizer: a.organizer || '',
      notes: a.notes || '',
      attachmentUrl: a.attachmentUrl || '',
      publicationStatus: a.publicationStatus || 'draf',
    });
    setModalOpen(true);
  };

  const syncPortalForStudent = async (studentId: string, nextAchievements: Achievement[]) => {
    const student = students.find((s) => s.id === studentId);
    if (!student) return;
    const inst = institutions.find((i) => i.id === student.institutionId);
    await syncStudentPortalProjection({
      student,
      institution: inst,
      academicYears,
      classes,
      subjects,
      grades,
      achievements: nextAchievements,
      tahfidzRecords,
      tahfidzTargets,
      studentReports,
      parentAnnouncements,
      actorUid: userProfile?.uid,
    });
  };

  const togglePublishAchievement = async (a: Achievement) => {
    if (!userProfile) return;
    const nextStatus: PublicationStatus =
      a.publicationStatus === 'dipublikasikan' ? 'draf' : 'dipublikasikan';
    const nowIso = new Date().toISOString().slice(0, 10);
    try {
      const updatePayload: Record<string, unknown> = {
        publicationStatus: nextStatus,
        ...(nextStatus === 'dipublikasikan' ? { publishedAt: nowIso, publishedBy: userProfile.uid } : {}),
      };
      await updateDocument('achievements', a.id, updatePayload);
      const updatedItem: Achievement = {
        ...a,
        publicationStatus: nextStatus,
        ...(nextStatus === 'dipublikasikan' ? { publishedAt: nowIso, publishedBy: userProfile.uid } : {}),
      };
      const nextList = achievements.map((item) => (item.id === a.id ? updatedItem : item));
      await syncPortalForStudent(a.studentId, nextList);
      showToast(
        'success',
        nextStatus === 'dipublikasikan' ? 'Prestasi Dipublikasikan ke Portal' : 'Ditarik ke Draf',
        a.activityName
      );
    } catch (err) {
      showToast('error', 'Gagal Mengubah Status Publikasi', formatFirestoreErrorMessage(err));
    }
  };

  const openWhatsappShare = (a: Achievement) => {
    const st = students.find((s) => s.id === a.studentId);
    const rawPhone = (st?.parentPhone || '').replace(/[^0-9]/g, '');
    const waPhone = rawPhone.startsWith('0') ? `62${rawPhone.slice(1)}` : rawPhone;
    const msg = encodeURIComponent(
      `Assalamu'alaikum Bapak/Ibu ${st?.parentName || 'Wali Murid'}, informasi dari Rumah Qur'an Temi: Prestasi baru ananda ${a.studentName} (${a.activityName} - ${RANK_LABELS[a.rank]} Tingkat ${LEVEL_LABELS[a.level]}) telah dipublikasikan di Portal Orang Tua.`
    );
    const url = waPhone ? `https://wa.me/${waPhone}?text=${msg}` : `https://wa.me/?text=${msg}`;
    window.location.assign(url);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    if (!form.studentId) {
      showToast('error', 'Siswa Wajib Dipilih');
      return;
    }
    setSaving(true);
    try {
      const student = students.find((s) => s.id === form.studentId);
      let attachmentId = editing?.attachmentId;

      if (uploadFile) {
        const processed = await processUploadFile(uploadFile);
        attachmentId = await uploadAttachment({
          institutionId: form.institutionId,
          module: 'achievement',
          fileName: processed.fileName,
          mimeType: processed.mimeType,
          dataUrl: processed.dataUrl,
          uploadedBy: userProfile.uid,
        });
      }

      const nowIso = new Date().toISOString().slice(0, 10);
      const isPub = form.publicationStatus === 'dipublikasikan';
      const payload = {
        institutionId: form.institutionId,
        studentId: form.studentId,
        studentName: student?.fullName || editing?.studentName || '',
        classId: student?.classId || editing?.classId || '',
        className: student?.className || editing?.className || '',
        activityName: form.activityName.trim(),
        category: form.category,
        level: form.level,
        rank: form.rank,
        eventDate: form.eventDate,
        organizer: form.organizer.trim(),
        notes: form.notes.trim(),
        attachmentId,
        attachmentUrl: form.attachmentUrl.trim(),
        publicationStatus: form.publicationStatus,
        publishedAt: isPub ? editing?.publishedAt || nowIso : undefined,
        publishedBy: isPub ? editing?.publishedBy || userProfile.uid : undefined,
      };

      if (editing) {
        const { institutionId: _i, ...updatable } = payload;
        await updateDocument('achievements', editing.id, updatable);
        const updatedAch: Achievement = { ...editing, ...updatable };
        const nextList = achievements.map((item) => (item.id === editing.id ? updatedAch : item));
        await syncPortalForStudent(payload.studentId, nextList);
        await recordActivityLog({
          institutionId: editing.institutionId,
          userId: userProfile.uid,
          userName: userProfile.displayName,
          userRole: userProfile.role,
          action: 'UPDATE',
          module: 'Prestasi Siswa',
          targetId: editing.id,
          description: `Memperbarui prestasi ${payload.activityName} (${payload.studentName})`,
        });
        showToast('success', 'Prestasi Diperbarui', payload.activityName);
      } else {
        const id = generateDocId('ach');
        await createDocument('achievements', id, { ...payload, createdBy: userProfile.uid });
        const createdAch: Achievement = { id, ...payload, createdBy: userProfile.uid };
        await syncPortalForStudent(payload.studentId, [...achievements, createdAch]);
        await recordActivityLog({
          institutionId: payload.institutionId,
          userId: userProfile.uid,
          userName: userProfile.displayName,
          userRole: userProfile.role,
          action: 'CREATE',
          module: 'Prestasi Siswa',
          targetId: id,
          description: `Menambahkan prestasi ${payload.activityName} untuk ${payload.studentName}`,
        });
        showToast('success', 'Prestasi Disimpan', payload.activityName);
      }
      setModalOpen(false);
    } catch (err) {
      showToast('error', 'Gagal Menyimpan Prestasi', formatFirestoreErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !userProfile) return;
    setDeleting(true);
    try {
      await deleteDocument('achievements', deleteTarget.id);
      const remaining = achievements.filter((item) => item.id !== deleteTarget.id);
      await syncPortalForStudent(deleteTarget.studentId, remaining);
      await recordActivityLog({
        institutionId: deleteTarget.institutionId,
        userId: userProfile.uid,
        userName: userProfile.displayName,
        userRole: userProfile.role,
        action: 'DELETE',
        module: 'Prestasi Siswa',
        targetId: deleteTarget.id,
        description: `Menghapus data prestasi ${deleteTarget.activityName}`,
      });
      showToast('success', 'Prestasi Dihapus');
      setDeleteTarget(null);
    } catch (err) {
      showToast('error', 'Gagal Menghapus Prestasi', formatFirestoreErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const studentHistory = useMemo(() => {
    if (!selectedStudentId) return [];
    return filtered.filter((a) => a.studentId === selectedStudentId);
  }, [filtered, selectedStudentId]);

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 font-display">
            {tab === 'dashboard'
              ? 'Dashboard Prestasi Siswa'
              : tab === 'data'
              ? 'Data & Galeri Prestasi Siswa'
              : 'Riwayat Prestasi per Siswa'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Dokumentasi kejuaraan, lomba, dan bukti sertifikat pencapaian siswa.
          </p>
        </div>
        {canWriteTeaching && (
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Catat Prestasi Baru
          </button>
        )}
      </div>

      {/* Filter Row */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama siswa atau nama lomba..."
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 text-xs sm:text-sm"
          />
        </div>
        <select
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value)}
          className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700"
        >
          <option value="all">Semua Bidang</option>
          {categories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={filterLevel}
          onChange={(e) => setFilterLevel(e.target.value)}
          className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700"
        >
          <option value="all">Semua Tingkat</option>
          {(Object.keys(LEVEL_LABELS) as AchievementLevel[]).map((lv) => (
            <option key={lv} value={lv}>{LEVEL_LABELS[lv]}</option>
          ))}
        </select>
        <select
          value={filterYear}
          onChange={(e) => setFilterYear(e.target.value)}
          className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700"
        >
          <option value="all">Semua Tahun</option>
          {years.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
      </div>

      {tab === 'dashboard' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4.5">
              <p className="text-xs text-slate-500">Total Prestasi</p>
              <p className="text-2xl font-bold text-slate-900 mt-1 font-mono-tabular">{stats.total}</p>
              <p className="text-[11px] text-teal-700 mt-1">Tercatat terverifikasi</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4.5">
              <p className="text-xs text-slate-500">Juara 1</p>
              <p className="text-2xl font-bold text-[#C8922B] mt-1 font-mono-tabular">{stats.j1}</p>
              <p className="text-[11px] text-slate-400 mt-1">Medali emas / terbaik 1</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4.5">
              <p className="text-xs text-slate-500">Juara 2</p>
              <p className="text-2xl font-bold text-slate-900 mt-1 font-mono-tabular">{stats.j2}</p>
              <p className="text-[11px] text-slate-400 mt-1">Terbaik 2</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4.5">
              <p className="text-xs text-slate-500">Juara 3</p>
              <p className="text-2xl font-bold text-slate-900 mt-1 font-mono-tabular">{stats.j3}</p>
              <p className="text-[11px] text-slate-400 mt-1">Terbaik 3</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Prestasi per Lembaga</h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.byInst}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="Jumlah" fill="#0D9488" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Prestasi per Bidang</h3>
              <div className="h-56">
                {stats.byCat.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    Belum ada data kategori
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={stats.byCat} dataKey="value" nameKey="name" outerRadius={75} label>
                        {stats.byCat.map((_, idx) => (
                          <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Prestasi per Tingkat</h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.byLevel} layout="vertical" margin={{ left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={95} />
                    <Tooltip />
                    <Bar dataKey="Jumlah" fill="#C8922B" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Top Students Leaderboard */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#C8922B]" />
              <h3 className="text-sm font-semibold text-slate-900">Siswa dengan Prestasi Terbanyak</h3>
            </div>
            <div className="divide-y divide-slate-100">
              {stats.topStudents.length === 0 ? (
                <p className="p-6 text-center text-sm text-slate-500">Belum ada data prestasi siswa.</p>
              ) : (
                stats.topStudents.map((st, idx) => (
                  <div key={idx} className="px-5 py-3 flex items-center justify-between text-sm">
                    <div className="flex items-center gap-3">
                      <span className="w-6 text-xs font-mono-tabular font-bold text-slate-400">
                        #{idx + 1}
                      </span>
                      <div>
                        <p className="font-semibold text-slate-900">{st.name}</p>
                        <p className="text-xs text-slate-500">{st.inst}</p>
                      </div>
                    </div>
                    <span className="font-mono-tabular font-bold text-teal-700">{st.count} prestasi</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}

      {tab === 'data' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.length === 0 ? (
            <div className="md:col-span-2 xl:col-span-3 bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              Belum ada data prestasi. Klik &ldquo;Catat Prestasi Baru&rdquo; untuk menambahkan pencapaian siswa.
            </div>
          ) : (
            filtered.map((a) => (
              <div key={a.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500">
                        {a.institutionId.toUpperCase()} · {a.className || '-'} · {formatDateId(a.eventDate)}
                      </p>
                      <h3 className="text-base font-bold text-slate-900 mt-1 leading-snug">
                        {a.activityName}
                      </h3>
                    </div>
                    <div className="w-9 h-9 rounded-lg bg-amber-50 text-[#C8922B] flex items-center justify-center shrink-0">
                      {a.rank === 'juara_1' ? <Trophy className="w-4 h-4" /> : <Medal className="w-4 h-4" />}
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-100 space-y-1.5 text-xs">
                    <p className="font-semibold text-teal-800">{a.studentName}</p>
                    <p className="text-slate-600">
                      {RANK_LABELS[a.rank]} · Tingkat {LEVEL_LABELS[a.level]} · {a.category}
                    </p>
                    {a.organizer && <p className="text-slate-500">Penyelenggara: {a.organizer}</p>}
                    {a.notes && <p className="text-slate-500 italic">{a.notes}</p>}
                    <p className="text-[11px] font-medium pt-0.5">
                      <span className={a.publicationStatus === 'dipublikasikan' ? 'text-teal-700' : 'text-amber-700'}>
                        {a.publicationStatus === 'dipublikasikan'
                          ? 'Terpublikasi ke Portal Orang Tua'
                          : 'Draf Internal (Belum Tampil di Portal)'}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                  <div>
                    {a.attachmentId ? (
                      <button
                        type="button"
                        onClick={() => setViewAttachmentId(a.attachmentId || null)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Lihat Sertifikat / Foto
                      </button>
                    ) : a.attachmentUrl ? (
                      <a
                        href={a.attachmentUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:underline"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Buka Tautan Bukti
                      </a>
                    ) : (
                      <span className="text-xs text-slate-400">Tanpa lampiran bukti</span>
                    )}
                  </div>

                  {canWriteTeaching && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => togglePublishAchievement(a)}
                        title={
                          a.publicationStatus === 'dipublikasikan'
                            ? 'Tarik dari Portal Orang Tua'
                            : 'Publikasikan ke Portal Orang Tua'
                        }
                        className={`p-1.5 rounded-md cursor-pointer ${
                          a.publicationStatus === 'dipublikasikan'
                            ? 'text-teal-700 bg-teal-50 hover:bg-teal-100'
                            : 'text-slate-500 hover:text-teal-700 hover:bg-teal-50'
                        }`}
                      >
                        <Globe className="w-4 h-4" />
                      </button>
                      {a.publicationStatus === 'dipublikasikan' && (
                        <button
                          type="button"
                          onClick={() => openWhatsappShare(a)}
                          title="Kabari Orang Tua via WhatsApp"
                          className="p-1.5 rounded-md text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                        >
                          <MessageCircle className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEdit(a)}
                        className="p-1.5 rounded-md text-slate-500 hover:text-teal-700 hover:bg-teal-50 cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(a)}
                        className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'riwayat' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="text-sm font-semibold text-slate-900">Pilih Siswa untuk Melihat Riwayat Prestasi</label>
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
            <p className="text-sm text-slate-500 py-8 text-center">
              Silakan pilih salah satu siswa untuk menampilkan seluruh riwayat prestasinya secara kronologis.
            </p>
          ) : studentHistory.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              Siswa ini belum memiliki catatan prestasi pada periode yang dipilih.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {studentHistory.map((item) => (
                <div key={item.id} className="py-3.5 flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <Award className="w-5 h-5 text-[#C8922B] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{item.activityName}</p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {RANK_LABELS[item.rank]} · {LEVEL_LABELS[item.level]} · {item.category} · {formatDateId(item.eventDate)}
                      </p>
                    </div>
                  </div>
                  {item.attachmentId && (
                    <button
                      type="button"
                      onClick={() => setViewAttachmentId(item.attachmentId || null)}
                      className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer shrink-0"
                    >
                      Lihat Sertifikat
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Achievement Form Modal */}
      {modalOpen && (
        <ModalShell
          title={editing ? 'Edit Data Prestasi' : 'Catat Prestasi Siswa'}
          onClose={() => setModalOpen(false)}
        >
          <form onSubmit={handleSave} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Lembaga *</label>
                <select
                  disabled={Boolean(editing) || !isSuperAdmin}
                  value={form.institutionId}
                  onChange={(e) => {
                    const inst = e.target.value as InstitutionId;
                    const first = students.find((s) => s.institutionId === inst && s.status === 'aktif');
                    setForm({ ...form, institutionId: inst, studentId: first?.id || '' });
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
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Kegiatan / Lomba *</label>
                <input
                  required
                  value={form.activityName}
                  onChange={(e) => setForm({ ...form, activityName: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Bidang Prestasi *</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tingkat Prestasi *</label>
                <select
                  value={form.level}
                  onChange={(e) => setForm({ ...form, level: e.target.value as AchievementLevel })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  {(Object.keys(LEVEL_LABELS) as AchievementLevel[]).map((lv) => (
                    <option key={lv} value={lv}>{LEVEL_LABELS[lv]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Peringkat *</label>
                <select
                  value={form.rank}
                  onChange={(e) => setForm({ ...form, rank: e.target.value as AchievementRank })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  {(Object.keys(RANK_LABELS) as AchievementRank[]).map((rk) => (
                    <option key={rk} value={rk}>{RANK_LABELS[rk]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Kegiatan *</label>
                <input
                  type="date"
                  required
                  value={form.eventDate}
                  onChange={(e) => setForm({ ...form, eventDate: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Penyelenggara</label>
                <input
                  value={form.organizer}
                  onChange={(e) => setForm({ ...form, organizer: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Unggah Foto / Sertifikat Bukti (JPG, PNG, WebP, atau PDF)
                </label>
                <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-600 cursor-pointer hover:bg-slate-100">
                  <Upload className="w-4 h-4 text-teal-700" />
                  <span>{uploadFile ? uploadFile.name : 'Pilih berkas foto atau sertifikat...'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Keterangan</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full p-2.5 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Status Publikasi Portal Orang Tua
                </label>
                <select
                  value={form.publicationStatus}
                  onChange={(e) =>
                    setForm({ ...form, publicationStatus: e.target.value as PublicationStatus })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="dipublikasikan">Publikasikan ke Portal Orang Tua</option>
                  <option value="draf">Simpan sebagai Draf Internal</option>
                </select>
              </div>
            </div>
            <ModalFooter saving={saving} onCancel={() => setModalOpen(false)} />
          </form>
        </ModalShell>
      )}

      <AttachmentViewerModal
        attachmentId={viewAttachmentId}
        title="Bukti Sertifikat / Foto Prestasi"
        onClose={() => setViewAttachmentId(null)}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Data Prestasi"
        message={`Yakin ingin menghapus catatan prestasi "${deleteTarget?.activityName}"?`}
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
