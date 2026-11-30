import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
} from 'recharts';
import {
  Search,
  UserCheck,
  GraduationCap,
  Award,
  FileText,
  Bell,
  Users,
  BookOpen,
  LayoutDashboard,
  Download,
  Eye,
  Lock,
  ArrowLeft,
  Plus,
  Trash2,
  CheckCheck,
  Menu,
  X,
  Trophy,
  Medal,
  MessageCircle,
  Mail,
  Building2,
} from 'lucide-react';
import {
  INSTITUTION_LIST,
  InstitutionScope,
  LEVEL_LABELS,
  ParentPortalAchievementItem,
  ParentPortalDirectoryEntry,
  ParentPortalNotificationItem,
  ParentPortalProfile,
  ParentPortalReportItem,
  RANK_LABELS,
} from '../types';
import {
  computePortalAccessKey,
  fetchPortalDirectory,
  fetchPortalProfile,
} from '../services/firestoreService';
import { exportStudentReportPdf, formatDateId } from '../utils/exportUtils';
import { AttachmentViewerModal } from '../components/AttachmentViewerModal';

type PortalMenu =
  | 'dashboard'
  | 'profil'
  | 'nilai'
  | 'prestasi'
  | 'rapor'
  | 'notifikasi'
  | 'kelola';

interface PinnedChild {
  studentId: string;
  portalKey: string;
  fullName: string;
  institutionId: InstitutionScope;
  institutionName: string;
  className: string;
}

const STORAGE_CHILDREN_KEY = 'rqt_parent_children_v1';
const STORAGE_READ_NOTIFS_KEY = 'rqt_parent_read_notifs_v1';

export function ParentPortalPage({
  onBackToLogin,
  backLabel = 'Login Staf / Guru',
  embedded = false,
}: {
  onBackToLogin: () => void;
  backLabel?: string;
  embedded?: boolean;
}) {
  const [directory, setDirectory] = useState<ParentPortalDirectoryEntry[]>([]);
  const [dirLoading, setDirLoading] = useState(true);
  const [dirError, setDirError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [instFilter, setInstFilter] = useState<InstitutionScope>('all');

  const [pinnedChildren, setPinnedChildren] = useState<PinnedChild[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_CHILDREN_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [readNotifIds, setReadNotifIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_READ_NOTIFS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [activeProfile, setActiveProfile] = useState<ParentPortalProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [activeMenu, setActiveMenu] = useState<PortalMenu>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Search view vs Child Workspace view
  const [showSearchMode, setShowSearchMode] = useState(true);

  // NIS verification modal state
  const [verifyTarget, setVerifyTarget] = useState<ParentPortalDirectoryEntry | null>(null);
  const [nisInput, setNisInput] = useState('');
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  // Sub-page interactive states
  const [semesterFilter, setSemesterFilter] = useState<string>('all');
  const [selectedAchievement, setSelectedAchievement] = useState<ParentPortalAchievementItem | null>(null);
  const [viewAttachmentId, setViewAttachmentId] = useState<string | null>(null);
  const [previewReport, setPreviewReport] = useState<ParentPortalReportItem | null>(null);
  const [notifFilter, setNotifFilter] = useState<'all' | ParentPortalNotificationItem['type']>('all');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CHILDREN_KEY, JSON.stringify(pinnedChildren));
    } catch {
      // Ignore storage quota errors
    }
  }, [pinnedChildren]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_READ_NOTIFS_KEY, JSON.stringify(readNotifIds));
    } catch {
      // Ignore storage quota errors
    }
  }, [readNotifIds]);

  const loadDirectory = async () => {
    setDirLoading(true);
    setDirError(null);
    try {
      const list = await fetchPortalDirectory('all');
      setDirectory(list);
    } catch {
      setDirError('Gagal memuat direktori siswa. Periksa koneksi internet Anda.');
    } finally {
      setDirLoading(false);
    }
  };

  useEffect(() => {
    loadDirectory();
  }, []);

  // Auto-load first pinned child on initial visit if available
  useEffect(() => {
    if (pinnedChildren.length > 0 && !activeProfile) {
      const first = pinnedChildren[0];
      setLoadingProfile(true);
      fetchPortalProfile(first.portalKey)
        .then((prof) => {
          if (prof) {
            setActiveProfile(prof);
            setShowSearchMode(false);
          } else {
            // Stale pinned entry (e.g. verificationMode changed)
            setPinnedChildren((prev) => prev.filter((c) => c.studentId !== first.studentId));
          }
        })
        .catch(() => {})
        .finally(() => setLoadingProfile(false));
    }
  }, []);

  const filteredDirectory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return directory.filter((entry) => {
      if (instFilter !== 'all' && entry.institutionId !== instFilter) return false;
      if (
        q &&
        !entry.fullName.toLowerCase().includes(q) &&
        !entry.className.toLowerCase().includes(q) &&
        !entry.institutionName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [directory, searchQuery, instFilter]);

  const openChildByKey = async (portalKey: string, entryMeta?: ParentPortalDirectoryEntry) => {
    setLoadingProfile(true);
    try {
      const prof = await fetchPortalProfile(portalKey);
      if (!prof) {
        return false;
      }
      setActiveProfile(prof);
      setShowSearchMode(false);
      setActiveMenu('dashboard');
      setSemesterFilter('all');
      setPinnedChildren((prev) => {
        const filtered = prev.filter((c) => c.studentId !== prof.studentId);
        return [
          {
            studentId: prof.studentId,
            portalKey: prof.portalKey,
            fullName: prof.fullName,
            institutionId: prof.institutionId,
            institutionName: prof.institutionName || entryMeta?.institutionName || '',
            className: prof.className,
          },
          ...filtered,
        ].slice(0, 8);
      });
      return true;
    } finally {
      setLoadingProfile(false);
    }
  };

  const handleSelectDirectoryEntry = async (entry: ParentPortalDirectoryEntry) => {
    // Check if already pinned in session
    const existingPin = pinnedChildren.find((c) => c.studentId === entry.studentId);
    if (existingPin) {
      const ok = await openChildByKey(existingPin.portalKey, entry);
      if (ok) return;
    }

    if (entry.verificationMode === 'open') {
      const ok = await openChildByKey(entry.studentId, entry);
      if (!ok) {
        setVerifyError('Profil portal siswa belum disinkronkan oleh admin.');
      }
      return;
    }

    setVerifyTarget(entry);
    setNisInput('');
    setVerifyError(null);
  };

  const handleVerifyNisSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyTarget) return;
    setVerifying(true);
    setVerifyError(null);
    try {
      const key = await computePortalAccessKey(verifyTarget.studentId, nisInput, 'nis');
      const ok = await openChildByKey(key, verifyTarget);
      if (!ok) {
        setVerifyError(
          'Nomor Induk Siswa (NIS) tidak cocok. Pastikan penulisan NIS benar atau hubungi wali kelas / admin lembaga.'
        );
      } else {
        setVerifyTarget(null);
      }
    } catch {
      setVerifyError('Gagal memverifikasi data siswa.');
    } finally {
      setVerifying(false);
    }
  };

  const handleRemovePinnedChild = (studentId: string) => {
    const next = pinnedChildren.filter((c) => c.studentId !== studentId);
    setPinnedChildren(next);
    if (activeProfile?.studentId === studentId) {
      if (next.length > 0) {
        openChildByKey(next[0].portalKey);
      } else {
        setActiveProfile(null);
        setShowSearchMode(true);
      }
    }
  };

  // Derived Academic Stats for Active Child
  const academicStats = useMemo(() => {
    if (!activeProfile) {
      return {
        avgAll: 0,
        semesters: [] as string[],
        filteredGrades: [],
        semesterTrend: [] as Array<{ periode: string; RataRata: number; Mapel: number }>,
      };
    }
    const grades = activeProfile.publishedGrades || [];
    const semSet = new Set<string>();
    const semMap = new Map<string, number[]>();
    for (const g of grades) {
      const label = `${g.academicYearName} · ${g.semester}`;
      semSet.add(label);
      const arr = semMap.get(label) || [];
      arr.push(g.finalScore);
      semMap.set(label, arr);
    }
    const semesters = Array.from(semSet);
    const filteredGrades =
      semesterFilter === 'all'
        ? grades
        : grades.filter((g) => `${g.academicYearName} · ${g.semester}` === semesterFilter);

    const avgAll =
      filteredGrades.length > 0
        ? Number((filteredGrades.reduce((s, g) => s + g.finalScore, 0) / filteredGrades.length).toFixed(1))
        : 0;

    const semesterTrend = Array.from(semMap.entries()).map(([periode, arr]) => ({
      periode,
      RataRata: Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1)),
      Mapel: arr.length,
    }));

    return { avgAll, semesters, filteredGrades, semesterTrend };
  }, [activeProfile, semesterFilter]);

  const unreadCount = useMemo(() => {
    if (!activeProfile) return 0;
    return (activeProfile.notifications || []).filter((n) => !readNotifIds.includes(n.id)).length;
  }, [activeProfile, readNotifIds]);

  const filteredNotifications = useMemo(() => {
    if (!activeProfile) return [];
    const list = activeProfile.notifications || [];
    if (notifFilter === 'all') return list;
    return list.filter((n) => n.type === notifFilter);
  }, [activeProfile, notifFilter]);

  const markAllNotifsRead = () => {
    if (!activeProfile) return;
    const allIds = (activeProfile.notifications || []).map((n) => n.id);
    setReadNotifIds((prev) => Array.from(new Set([...prev, ...allIds])));
  };

  const handleDownloadReportPdf = (rep: ParentPortalReportItem) => {
    if (!activeProfile) return;
    const semGrades = (activeProfile.publishedGrades || []).filter(
      (g) => g.academicYearId === rep.academicYearId && g.semester === rep.semester
    );
    exportStudentReportPdf({
      studentName: activeProfile.fullName,
      institutionName: activeProfile.institutionName,
      institutionId: activeProfile.institutionId,
      className: activeProfile.className,
      academicYearName: rep.academicYearName,
      semester: rep.semester,
      parentName: activeProfile.parentName,
      homeroomTeacherName: activeProfile.homeroomTeacherName,
      averageScore: rep.averageScore,
      tahfidzAyat: rep.tahfidzAyat,
      juzEquivalent: activeProfile.tahfidzSummary.juzEquivalent,
      achievementCount: rep.achievementCount,
      homeroomNotes: rep.homeroomNotes,
      issuedAt: rep.issuedAt,
      issuedByName: rep.issuedByName,
      grades: semGrades.map((g) => ({
        subjectName: g.subjectName,
        kkm: g.kkm,
        taskScore: g.taskScore,
        practiceScore: g.practiceScore,
        examScore: g.examScore,
        finalScore: g.finalScore,
        description: g.learningDescription || g.notes,
      })),
      achievements: (activeProfile.publishedAchievements || []).map((a) => ({
        activityName: a.activityName,
        rankLabel: RANK_LABELS[a.rank],
        levelLabel: LEVEL_LABELS[a.level],
        eventDate: a.eventDate,
      })),
    });
  };

  const handleShareWhatsappSummary = () => {
    if (!activeProfile) return;
    const summaryText = encodeURIComponent(
      `Ringkasan Perkembangan Ananda ${activeProfile.fullName} (${activeProfile.institutionName} · ${activeProfile.className}):\n` +
        `- Rata-rata Nilai Terpublikasi: ${academicStats.avgAll || '-'}\n` +
        `- Hafalan Al-Qur'an: ${activeProfile.tahfidzSummary.uniqueAyahs} ayat (${activeProfile.tahfidzSummary.juzEquivalent} Juz)\n` +
        `- Prestasi Terpublikasi: ${activeProfile.publishedAchievements.length} capaian\n` +
        `- Rapor Diterbitkan: ${activeProfile.publishedReports.length} semester`
    );
    window.location.assign(`https://wa.me/?text=${summaryText}`);
  };

  const handleShareEmailSummary = () => {
    if (!activeProfile) return;
    const subject = encodeURIComponent(
      `Perkembangan Belajar ${activeProfile.fullName} - Rumah Qur'an Temi`
    );
    const body = encodeURIComponent(
      `Assalamu'alaikum,\n\nBerikut ringkasan perkembangan pendidikan ananda ${activeProfile.fullName} (${activeProfile.institutionName}, ${activeProfile.className}):\n` +
        `- Rata-rata Nilai Akademik: ${academicStats.avgAll || '-'}\n` +
        `- Capaian Hafalan Al-Qur'an: ${activeProfile.tahfidzSummary.uniqueAyahs} ayat (~${activeProfile.tahfidzSummary.juzEquivalent} Juz)\n` +
        `- Prestasi Terpublikasi: ${activeProfile.publishedAchievements.length}\n` +
        `- Rapor Semester Tersedia: ${activeProfile.publishedReports.length}\n\nWassalamu'alaikum.`
    );
    window.location.assign(`mailto:?subject=${subject}&body=${body}`);
  };

  const navItems: Array<{ id: PortalMenu; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { id: 'dashboard', label: 'Dashboard Anak', icon: LayoutDashboard },
    { id: 'profil', label: 'Profil Anak', icon: UserCheck },
    { id: 'nilai', label: 'Nilai Akademik', icon: GraduationCap },
    { id: 'prestasi', label: 'Prestasi Anak', icon: Award },
    { id: 'rapor', label: 'Laporan Hasil Belajar', icon: FileText },
    { id: 'notifikasi', label: 'Notifikasi', icon: Bell, badge: unreadCount > 0 ? unreadCount : undefined },
    { id: 'kelola', label: 'Kelola Anak & Info', icon: Users },
  ];

  // SCREEN 1: Fast Student Search (No-Login Portal Landing)
  if (showSearchMode || !activeProfile) {
    return (
      <div className={embedded ? 'bg-[#F8FAFB] text-slate-900 rounded-xl border border-slate-200 overflow-hidden' : 'min-h-screen bg-[#F8FAFB] text-slate-900'}>
        {/* Header Bar */}
        <header className={embedded ? 'bg-white border-b border-slate-200' : 'bg-white border-b border-slate-200 sticky top-0 z-30'}>
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-teal-700 text-white flex items-center justify-center font-bold text-sm">
                RQ
              </div>
              <div>
                <h1 className="text-sm sm:text-base font-bold text-slate-900 font-display leading-tight">
                  Portal Orang Tua / Wali Murid
                </h1>
                <p className="text-[11px] text-slate-500">
                  Yayasan Pendidikan Rumah Qur&apos;an Temi · Akses Cepat Tanpa Login
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {activeProfile && (
                <button
                  type="button"
                  onClick={() => setShowSearchMode(false)}
                  className="h-9 px-3 rounded-lg bg-teal-50 text-teal-800 text-xs font-semibold hover:bg-teal-100 cursor-pointer"
                >
                  Kembali ke {activeProfile.fullName}
                </button>
              )}
              <button
                type="button"
                onClick={onBackToLogin}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {backLabel}
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
          {/* Search Hero Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-[#C8922B] uppercase tracking-wider">
                Pantau Perkembangan Ananda
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 font-display mt-1">
                Cari Nama Siswa Rumah Qur&apos;an Temi
              </h2>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                Ketik nama lengkap anak atau nama kelas untuk melihat perkembangan nilai akademik terpublikasi,
                prestasi, capaian hafalan Al-Qur&apos;an, dan unduh rapor semester.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Ketik nama siswa (contoh: Khadijah, Aisyah, Fatih, Hafshah)..."
                  className="w-full h-11 pl-10 pr-4 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
                />
              </div>

              <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setInstFilter('all')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    instFilter === 'all' ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Semua
                </button>
                {INSTITUTION_LIST.map((inst) => (
                  <button
                    key={inst.id}
                    type="button"
                    onClick={() => setInstFilter(inst.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      instFilter === inst.id ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {inst.code}
                  </button>
                ))}
              </div>
            </div>

            {/* Pinned children quick switch */}
            {pinnedChildren.length > 0 && (
              <div className="pt-4 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-500 mb-2">
                  Anak yang Baru Dibuka di Perangkat Ini:
                </p>
                <div className="flex flex-wrap gap-2">
                  {pinnedChildren.map((child) => (
                    <button
                      key={child.studentId}
                      type="button"
                      onClick={() => openChildByKey(child.portalKey)}
                      className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-teal-200 bg-teal-50/70 text-xs font-semibold text-teal-900 hover:bg-teal-100 cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5 text-teal-700" />
                      <span>{child.fullName}</span>
                      <span className="text-teal-700/70 font-normal">
                        · {child.institutionId.toUpperCase()} · {child.className}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Search Results */}
          {dirLoading || loadingProfile ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
              {loadingProfile ? 'Membuka profil perkembangan anak...' : 'Memuat daftar siswa Rumah Qur\'an Temi...'}
            </div>
          ) : dirError ? (
            <div className="bg-white border border-red-200 rounded-xl p-8 text-center space-y-3">
              <p className="text-sm text-red-700">{dirError}</p>
              <button
                type="button"
                onClick={loadDirectory}
                className="px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold cursor-pointer"
              >
                Muat Ulang
              </button>
            </div>
          ) : filteredDirectory.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-800">
                {directory.length === 0
                  ? 'Belum Ada Data Siswa Portal yang Aktif'
                  : 'Nama Siswa Tidak Ditemukan'}
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {directory.length === 0
                  ? 'Minta Admin Lembaga atau Super Admin untuk mengaktifkan data siswa atau menjalankan sinkronisasi Portal Orang Tua di Pengaturan Lembaga.'
                  : 'Coba periksa ejaan nama anak atau ubah filter lembaga di atas.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredDirectory.map((entry) => (
                <button
                  key={entry.studentId}
                  type="button"
                  onClick={() => handleSelectDirectoryEntry(entry)}
                  className="text-left bg-white border border-slate-200 hover:border-teal-600 rounded-xl p-5 transition-colors cursor-pointer flex flex-col justify-between gap-4 group"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-teal-700">
                        {entry.institutionId.toUpperCase()} · {entry.className}
                      </p>
                      {entry.verificationMode === 'nis' && (
                        <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-label="Memerlukan Verifikasi NIS" />
                      )}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-1 group-hover:text-teal-800">
                      {entry.fullName}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">{entry.institutionName}</p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                    <span className="font-mono-tabular">
                      {entry.publishedGradesCount || 0} nilai · {entry.publishedAchievementsCount || 0} prestasi · {entry.publishedReportsCount || 0} rapor
                    </span>
                    <span className="font-semibold text-teal-700 group-hover:translate-x-0.5 transition-transform">
                      Buka &rarr;
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </main>

        {/* NIS Verification Modal */}
        {verifyTarget && (
          <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#C8922B]">Verifikasi Wali Murid</p>
                  <h3 className="text-lg font-bold text-slate-900 font-display mt-0.5">
                    {verifyTarget.fullName}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {verifyTarget.institutionName} · {verifyTarget.className}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setVerifyTarget(null)}
                  className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                Untuk menjaga privasi data anak, masukkan <strong>Nomor Induk Siswa (NIS)</strong> ananda
                untuk membuka profil nilai, prestasi, dan rapor semester.
              </p>

              {verifyError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {verifyError}
                </div>
              )}

              <form onSubmit={handleVerifyNisSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nomor Induk Siswa (NIS) *
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={nisInput}
                    onChange={(e) => setNisInput(e.target.value)}
                    placeholder="cth. SD-2304 atau TKQ-2601"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono-tabular focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setVerifyTarget(null)}
                    className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={verifying}
                    className="px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer disabled:opacity-60"
                  >
                    {verifying ? 'Memeriksa...' : 'Buka Profil Anak'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // SCREEN 2: Active Child Parent Portal Workspace (7 Menus)
  return (
    <div className={embedded ? 'min-h-[680px] bg-[#F8FAFB] flex text-slate-900 rounded-xl border border-slate-200 overflow-hidden' : 'min-h-screen bg-[#F8FAFB] flex text-slate-900'}>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 bg-white border-r border-slate-200 flex-col justify-between shrink-0">
        <div>
          <div className="h-16 px-5 border-b border-slate-200 flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center font-bold text-xs">
              RQ
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 font-display truncate">
                Portal Orang Tua
              </p>
              <p className="text-[11px] text-slate-500 truncate">Rumah Qur&apos;an Temi</p>
            </div>
          </div>

          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeMenu === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveMenu(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-teal-50 text-teal-800'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className={`w-4 h-4 ${active ? 'text-teal-700' : 'text-slate-400'}`} />
                    {item.label}
                  </span>
                  {item.badge !== undefined && (
                    <span className="font-mono-tabular text-[11px] font-bold text-[#C8922B]">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200 space-y-2">
          <button
            type="button"
            onClick={() => setShowSearchMode(true)}
            className="w-full h-9 px-3 rounded-lg border border-teal-700 text-teal-800 text-xs font-semibold hover:bg-teal-50 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            Cari Nama Siswa Lain
          </button>
          <button
            type="button"
            onClick={onBackToLogin}
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-slate-600 text-xs font-medium hover:bg-slate-50 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {backLabel}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 max-w-[80vw] bg-white h-full flex flex-col justify-between p-4 z-10">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-3">
                <span className="font-bold text-slate-900 font-display text-sm">
                  Portal Orang Tua RQT
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1 text-slate-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeMenu === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveMenu(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        active ? 'bg-teal-50 text-teal-800' : 'text-slate-600'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4" />
                        {item.label}
                      </span>
                      {item.badge !== undefined && (
                        <span className="font-mono-tabular font-bold text-[#C8922B]">{item.badge}</span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>
            <div className="space-y-2 pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowSearchMode(true);
                }}
                className="w-full h-9 rounded-lg border border-teal-700 text-teal-800 text-xs font-semibold cursor-pointer"
              >
                Cari Nama Siswa Lain
              </button>
              <button
                type="button"
                onClick={onBackToLogin}
                className="w-full h-9 rounded-lg border border-slate-200 text-slate-600 text-xs font-medium cursor-pointer"
              >
                Login Staf / Guru
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 h-16 px-4 lg:px-6 flex items-center justify-between gap-3 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-600 cursor-pointer"
              aria-label="Buka Menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-teal-700 font-semibold truncate">
                {activeProfile.institutionName} · {activeProfile.className}
              </p>
              <h1 className="text-sm sm:text-base font-bold text-slate-900 font-display truncate">
                {activeProfile.fullName}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {pinnedChildren.length > 1 && (
              <select
                value={activeProfile.studentId}
                onChange={(e) => {
                  const chosen = pinnedChildren.find((c) => c.studentId === e.target.value);
                  if (chosen) openChildByKey(chosen.portalKey);
                }}
                aria-label="Pilih Profil Anak"
                className="h-9 px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 max-w-[180px]"
              >
                {pinnedChildren.map((c) => (
                  <option key={c.studentId} value={c.studentId}>
                    {c.fullName} ({c.institutionId.toUpperCase()})
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => setActiveMenu('notifikasi')}
              className="relative p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              aria-label="Notifikasi"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 px-1 min-w-[16px] h-4 rounded-md bg-[#C8922B] text-white text-[10px] font-mono-tabular font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowSearchMode(true)}
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Cari Anak Lain
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-6xl w-full mx-auto space-y-5">
          {/* Multi-child Banner if >1 child pinned */}
          {pinnedChildren.length > 1 && (
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-semibold text-slate-600">
                Pindah Profil Anak ({pinnedChildren.length} terhubung):
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {pinnedChildren.map((c) => (
                  <button
                    key={c.studentId}
                    type="button"
                    onClick={() => openChildByKey(c.portalKey)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border ${
                      c.studentId === activeProfile.studentId
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {c.fullName} · {c.institutionId.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* MENU 1: DASHBOARD ANAK */}
          {activeMenu === 'dashboard' && (
            <div className="space-y-5">
              {/* Identity Banner */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-teal-700">
                    {activeProfile.institutionName}
                  </p>
                  <h2 className="text-xl font-bold text-slate-900 font-display mt-0.5">
                    {activeProfile.fullName}
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    Kelas {activeProfile.className} ·{' '}
                    {activeProfile.academicYearName || 'TA 2026/2027'} · Wali Murid:{' '}
                    <strong className="text-slate-800">{activeProfile.parentName || '-'}</strong>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveMenu('rapor')}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Lihat Rapor ({activeProfile.publishedReports.length})
                  </button>
                  <button
                    type="button"
                    onClick={handleShareWhatsappSummary}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-700" />
                    Simpan ke WhatsApp
                  </button>
                </div>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4.5">
                  <p className="text-xs text-slate-500">Rata-Rata Nilai Terpublikasi</p>
                  <p className="text-2xl font-bold text-teal-800 mt-1 font-mono-tabular">
                    {academicStats.avgAll || '-'}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Dari {activeProfile.publishedGrades.length} nilai tervalidasi
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-4.5">
                  <p className="text-xs text-slate-500">Hafalan Al-Qur&apos;an</p>
                  <p className="text-2xl font-bold text-slate-900 mt-1 font-mono-tabular">
                    {activeProfile.tahfidzSummary.uniqueAyahs}{' '}
                    <span className="text-sm font-normal text-slate-500">ayat</span>
                  </p>
                  <p className="text-[11px] text-teal-700 mt-1 font-mono-tabular">
                    ~{activeProfile.tahfidzSummary.juzEquivalent} Juz · Target {activeProfile.tahfidzSummary.targetProgressPct}%
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-4.5">
                  <p className="text-xs text-slate-500">Prestasi Siswa</p>
                  <p className="text-2xl font-bold text-[#C8922B] mt-1 font-mono-tabular">
                    {activeProfile.publishedAchievements.length}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">Pencapaian terpublikasi</p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-4.5">
                  <p className="text-xs text-slate-500">Rapor Semester</p>
                  <p className="text-2xl font-bold text-slate-900 mt-1 font-mono-tabular">
                    {activeProfile.publishedReports.length}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">Siap dilihat &amp; diunduh PDF</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Recent Published Grades */}
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">Ringkasan Nilai Akademik</h3>
                    <button
                      type="button"
                      onClick={() => setActiveMenu('nilai')}
                      className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                    >
                      Lihat Semua &rarr;
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {activeProfile.publishedGrades.length === 0 ? (
                      <p className="p-6 text-center text-xs text-slate-500">
                        Belum ada nilai akademik yang dipublikasikan lembaga.
                      </p>
                    ) : (
                      activeProfile.publishedGrades.slice(0, 5).map((g) => (
                        <div key={g.id} className="px-5 py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {g.subjectName}
                            </p>
                            <p className="text-xs text-slate-500">
                              {g.academicYearName} · {g.semester} · KKM {g.kkm}
                            </p>
                          </div>
                          <span
                            className={`text-base font-bold font-mono-tabular ${
                              g.finalScore >= g.kkm ? 'text-teal-700' : 'text-red-600'
                            }`}
                          >
                            {g.finalScore}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Recent Published Achievements */}
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">Prestasi Terbaru</h3>
                    <button
                      type="button"
                      onClick={() => setActiveMenu('prestasi')}
                      className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                    >
                      Lihat Semua &rarr;
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {activeProfile.publishedAchievements.length === 0 ? (
                      <p className="p-6 text-center text-xs text-slate-500">
                        Belum ada prestasi yang dipublikasikan untuk ananda.
                      </p>
                    ) : (
                      activeProfile.publishedAchievements.slice(0, 4).map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => setSelectedAchievement(a)}
                          className="w-full text-left px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {a.activityName}
                            </p>
                            <p className="text-xs text-slate-500">
                              {RANK_LABELS[a.rank]} · {LEVEL_LABELS[a.level]} · {formatDateId(a.eventDate)}
                            </p>
                          </div>
                          <Trophy className="w-4 h-4 text-[#C8922B] shrink-0" />
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Latest Notifications Preview */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">Notifikasi &amp; Informasi Lembaga</h3>
                  <button
                    type="button"
                    onClick={() => setActiveMenu('notifikasi')}
                    className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                  >
                    Buka Semua ({activeProfile.notifications.length}) &rarr;
                  </button>
                </div>
                <div className="divide-y divide-slate-100">
                  {activeProfile.notifications.length === 0 ? (
                    <p className="p-6 text-center text-xs text-slate-500">
                      Belum ada pemberitahuan terbaru.
                    </p>
                  ) : (
                    activeProfile.notifications.slice(0, 3).map((n) => (
                      <div key={n.id} className="px-5 py-3.5">
                        <p className="text-xs text-slate-400 font-mono-tabular">
                          {formatDateId(n.createdAt)} · {n.type.toUpperCase()}
                        </p>
                        <p className="text-sm font-semibold text-slate-900 mt-0.5">{n.title}</p>
                        <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* MENU 2: PROFIL ANAK */}
          {activeMenu === 'profil' && (
            <div className="space-y-5">
              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <h2 className="text-lg font-bold text-slate-900 font-display mb-4">
                  Identitas &amp; Profil Siswa
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
                  <div>
                    <p className="text-xs text-slate-500">Nama Lengkap</p>
                    <p className="font-semibold text-slate-900 mt-0.5">{activeProfile.fullName}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Jenis Kelamin</p>
                    <p className="font-semibold text-slate-900 mt-0.5">
                      {activeProfile.gender === 'L' ? 'Laki-laki' : 'Perempuan'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Lembaga Pendidikan</p>
                    <p className="font-semibold text-teal-800 mt-0.5">{activeProfile.institutionName}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Kelas</p>
                    <p className="font-semibold text-slate-900 mt-0.5">{activeProfile.className}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Tahun Ajaran Aktif</p>
                    <p className="font-semibold text-slate-900 mt-0.5">
                      {activeProfile.academicYearName || '2026/2027'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Tahun Masuk / Status</p>
                    <p className="font-semibold text-slate-900 mt-0.5 capitalize">
                      {activeProfile.entryYear || '-'} · {activeProfile.status}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Nama Orang Tua / Wali</p>
                    <p className="font-semibold text-slate-900 mt-0.5">{activeProfile.parentName || '-'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Wali Kelas / Pembimbing</p>
                    <p className="font-semibold text-slate-900 mt-0.5">
                      {activeProfile.homeroomTeacherName || '-'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Read-only Tahfidz Summary */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <BookOpen className="w-5 h-5 text-teal-700" />
                    <div>
                      <h3 className="text-base font-bold text-slate-900 font-display">
                        Perkembangan Hafalan Al-Qur&apos;an (Tahfidz)
                      </h3>
                      <p className="text-xs text-slate-500">
                        Total {activeProfile.tahfidzSummary.uniqueAyahs} ayat unik tervalidasi (~
                        {activeProfile.tahfidzSummary.juzEquivalent} Juz) ·{' '}
                        {activeProfile.tahfidzSummary.completedSurahsCount} surat tuntas
                      </p>
                    </div>
                  </div>
                  {activeProfile.tahfidzSummary.targetAyatCount > 0 && (
                    <div className="text-right">
                      <p className="text-xs text-slate-500">
                        Capaian Target ({activeProfile.tahfidzSummary.targetAyatCount} ayat)
                      </p>
                      <p className="text-base font-bold font-mono-tabular text-teal-700">
                        {activeProfile.tahfidzSummary.targetProgressPct}%
                      </p>
                    </div>
                  )}
                </div>

                {activeProfile.tahfidzSummary.recentDeposits.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    Belum ada riwayat setoran hafalan tercatat.
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                          <th className="py-2.5 px-4">Tanggal</th>
                          <th className="py-2.5 px-4">Surah &amp; Ayat</th>
                          <th className="py-2.5 px-4">Jenis</th>
                          <th className="py-2.5 px-4">Penilaian</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeProfile.tahfidzSummary.recentDeposits.map((d) => (
                          <tr key={d.id}>
                            <td className="py-2.5 px-4 font-mono-tabular text-slate-600">
                              {formatDateId(d.depositDate)}
                            </td>
                            <td className="py-2.5 px-4 font-semibold text-slate-900">
                              {d.surahName} ({d.ayahStart}-{d.ayahEnd})
                            </td>
                            <td className="py-2.5 px-4 capitalize text-slate-700">{d.activityType}</td>
                            <td className="py-2.5 px-4 font-semibold text-teal-700">{d.quality}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MENU 3: NILAI AKADEMIK */}
          {activeMenu === 'nilai' && (
            <div className="space-y-5">
              <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 font-display">
                    Perkembangan Nilai Akademik Anak
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Hanya nilai yang telah divalidasi dan dipublikasikan oleh guru atau admin yang ditampilkan.
                  </p>
                </div>
                <select
                  value={semesterFilter}
                  onChange={(e) => setSemesterFilter(e.target.value)}
                  className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700"
                >
                  <option value="all">Semua Semester ({activeProfile.publishedGrades.length} mapel)</option>
                  {academicStats.semesters.map((sem) => (
                    <option key={sem} value={sem}>
                      {sem}
                    </option>
                  ))}
                </select>
              </div>

              {/* Progression Chart */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="text-sm font-bold text-slate-900 mb-3">
                    Grafik Perkembangan Nilai Antarsemester
                  </h3>
                  <div className="h-60">
                    {academicStats.semesterTrend.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-xs text-slate-400">
                        Belum ada data nilai terpublikasi
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={academicStats.semesterTrend}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                          <XAxis dataKey="periode" tick={{ fontSize: 11 }} />
                          <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                          <Tooltip
                            formatter={(val) => [`${Number(val ?? 0)}`, 'Rata-rata Nilai']}
                          />
                          <Line
                            type="monotone"
                            dataKey="RataRata"
                            stroke="#0D9488"
                            strokeWidth={2.5}
                            dot={{ r: 4, fill: '#C8922B' }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="text-sm font-bold text-slate-900 mb-3">
                    Perbandingan Nilai per Mata Pelajaran
                  </h3>
                  <div className="h-60">
                    {academicStats.filteredGrades.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-xs text-slate-400">
                        Belum ada nilai pada semester ini
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={academicStats.filteredGrades.map((g) => ({
                            mapel: g.subjectName.slice(0, 16),
                            NilaiAkhir: g.finalScore,
                          }))}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                          <XAxis dataKey="mapel" tick={{ fontSize: 10 }} />
                          <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                          <Tooltip
                            formatter={(val) => [`${Number(val ?? 0)}`, 'Nilai Akhir']}
                          />
                          <Bar dataKey="NilaiAkhir" fill="#C8922B" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>
              </div>

              {/* Grades Table */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">Rincian Nilai Mata Pelajaran</h3>
                  <span className="text-xs font-semibold text-teal-800 font-mono-tabular">
                    Rata-rata: {academicStats.avgAll || '-'}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4">Mata Pelajaran</th>
                        <th className="py-3 px-4">Semester</th>
                        <th className="py-3 px-4 text-right">KKM</th>
                        <th className="py-3 px-4 text-right">Tugas</th>
                        <th className="py-3 px-4 text-right">Praktik</th>
                        <th className="py-3 px-4 text-right">Ujian</th>
                        <th className="py-3 px-4 text-right">Akhir</th>
                        <th className="py-3 px-4">Deskripsi Perkembangan Belajar</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {academicStats.filteredGrades.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                            Belum ada nilai terpublikasi untuk filter yang dipilih.
                          </td>
                        </tr>
                      ) : (
                        academicStats.filteredGrades.map((g) => (
                          <tr key={g.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4 font-semibold text-slate-900">{g.subjectName}</td>
                            <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                              {g.academicYearName} · {g.semester}
                            </td>
                            <td className="py-3 px-4 text-right font-mono-tabular text-slate-500">{g.kkm}</td>
                            <td className="py-3 px-4 text-right font-mono-tabular">{g.taskScore}</td>
                            <td className="py-3 px-4 text-right font-mono-tabular">{g.practiceScore}</td>
                            <td className="py-3 px-4 text-right font-mono-tabular">{g.examScore}</td>
                            <td
                              className={`py-3 px-4 text-right font-mono-tabular font-bold ${
                                g.finalScore >= g.kkm ? 'text-teal-700' : 'text-red-600'
                              }`}
                            >
                              {g.finalScore}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-600 max-w-xs">
                              {g.learningDescription || g.notes || '-'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* MENU 4: PRESTASI ANAK */}
          {activeMenu === 'prestasi' && (
            <div className="space-y-5">
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <h2 className="text-lg font-bold text-slate-900 font-display">
                  Riwayat &amp; Sertifikat Prestasi Ananda
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Klik kartu prestasi untuk melihat detail perlombaan, foto kegiatan, atau dokumen sertifikat penghargaan.
                </p>
              </div>

              {activeProfile.publishedAchievements.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                  Belum ada catatan prestasi terpublikasi untuk {activeProfile.fullName}.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {activeProfile.publishedAchievements.map((ach) => (
                    <div
                      key={ach.id}
                      onClick={() => setSelectedAchievement(ach)}
                      className="bg-white border border-slate-200 hover:border-teal-600 rounded-xl p-5 flex flex-col justify-between gap-4 cursor-pointer transition-colors"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-xs text-slate-500">
                              {formatDateId(ach.eventDate)} · {ach.category}
                            </p>
                            <h3 className="text-base font-bold text-slate-900 mt-1 leading-snug">
                              {ach.activityName}
                            </h3>
                          </div>
                          <div className="w-9 h-9 rounded-lg bg-amber-50 text-[#C8922B] flex items-center justify-center shrink-0">
                            {ach.rank === 'juara_1' ? (
                              <Trophy className="w-4 h-4" />
                            ) : (
                              <Medal className="w-4 h-4" />
                            )}
                          </div>
                        </div>

                        <div className="mt-3 pt-3 border-t border-slate-100 text-xs space-y-1 text-slate-600">
                          <p className="font-semibold text-teal-800">
                            {RANK_LABELS[ach.rank]} · Tingkat {LEVEL_LABELS[ach.level]}
                          </p>
                          {ach.organizer && <p>Penyelenggara: {ach.organizer}</p>}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-teal-700">
                        <span>
                          {ach.publicAttachmentId || ach.attachmentUrl
                            ? 'Ada Foto / Sertifikat'
                            : 'Detail Pencapaian'}
                        </span>
                        <span>Buka Detail &rarr;</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* MENU 5: LAPORAN HASIL BELAJAR */}
          {activeMenu === 'rapor' && (
            <div className="space-y-5">
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <h2 className="text-lg font-bold text-slate-900 font-display">
                  Laporan Hasil Belajar Semester (Rapor PDF)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Rapor resmi tersedia apabila telah diterbitkan oleh wali kelas / admin lembaga.
                </p>
              </div>

              {activeProfile.publishedReports.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                  Belum ada laporan hasil belajar semester yang diterbitkan oleh lembaga.
                </div>
              ) : (
                <div className="space-y-4">
                  {activeProfile.publishedReports.map((rep) => (
                    <div
                      key={rep.id}
                      className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <p className="text-xs font-semibold text-teal-700">
                          Diterbitkan {formatDateId(rep.issuedAt)} · Oleh {rep.issuedByName}
                        </p>
                        <h3 className="text-base font-bold text-slate-900">
                          Rapor Semester {rep.semester} · Tahun Ajaran {rep.academicYearName}
                        </h3>
                        <p className="text-xs text-slate-600 font-mono-tabular">
                          Rata-rata Nilai: <strong className="text-slate-900">{rep.averageScore}</strong> ·{' '}
                          {rep.subjectCount} Mata Pelajaran · Hafalan: {rep.tahfidzAyat} ayat · Prestasi:{' '}
                          {rep.achievementCount}
                        </p>
                        {rep.homeroomNotes && (
                          <p className="text-xs text-slate-600 italic pt-1">
                            Catatan Wali Kelas: &ldquo;{rep.homeroomNotes}&rdquo;
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPreviewReport(rep)}
                          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Pratinjau
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadReportPdf(rep)}
                          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Unduh Rapor PDF
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* MENU 6: NOTIFIKASI */}
          {activeMenu === 'notifikasi' && (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 font-display">
                    Notifikasi &amp; Pengumuman Orang Tua
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Pemberitahuan otomatis saat nilai dipublikasikan, rapor terbit, prestasi tercatat, atau ada pengumuman lembaga.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={markAllNotifsRead}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5 text-teal-700" />
                    Tandai Semua Dibaca
                  </button>
                  <button
                    type="button"
                    onClick={handleShareWhatsappSummary}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-700" />
                    WhatsApp
                  </button>
                  <button
                    type="button"
                    onClick={handleShareEmailSummary}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#C8922B]" />
                    Email
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 bg-white border border-slate-200 rounded-xl p-2">
                {(
                  [
                    ['all', 'Semua'],
                    ['nilai', 'Nilai Akademik'],
                    ['rapor', 'Rapor'],
                    ['prestasi', 'Prestasi'],
                    ['pengumuman', 'Pengumuman Lembaga'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setNotifFilter(val)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      notifFilter === val ? 'bg-teal-700 text-white' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                {filteredNotifications.length === 0 ? (
                  <p className="p-10 text-center text-sm text-slate-500">
                    Tidak ada notifikasi pada kategori ini.
                  </p>
                ) : (
                  filteredNotifications.map((n) => {
                    const isRead = readNotifIds.includes(n.id);
                    return (
                      <div
                        key={n.id}
                        onClick={() =>
                          setReadNotifIds((prev) => (prev.includes(n.id) ? prev : [...prev, n.id]))
                        }
                        className={`p-5 cursor-pointer transition-colors ${
                          isRead ? 'bg-white' : 'bg-teal-50/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-teal-800 uppercase">
                            {n.type} · {formatDateId(n.createdAt)}
                          </span>
                          {!isRead && (
                            <span className="text-[11px] font-semibold text-[#C8922B]">Baru</span>
                          )}
                        </div>
                        <h4 className="text-sm font-bold text-slate-900 mt-1">{n.title}</h4>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">{n.message}</p>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* MENU 7: KELOLA ANAK & INFO WALI */}
          {activeMenu === 'kelola' && (
            <div className="space-y-5">
              <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 font-display">
                    Kelola Daftar Anak Terhubung
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tambahkan lebih dari satu anak agar orang tua dapat berpindah profil dengan cepat di browser ini.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSearchMode(true)}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Cari &amp; Tambah Anak Lain
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                {pinnedChildren.map((c) => (
                  <div key={c.studentId} className="p-4.5 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{c.fullName}</p>
                      <p className="text-xs text-slate-500">
                        {c.institutionName} · {c.className}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          openChildByKey(c.portalKey);
                          setActiveMenu('dashboard');
                        }}
                        className="px-3 py-1.5 rounded-lg border border-teal-700 text-teal-800 text-xs font-semibold hover:bg-teal-50 cursor-pointer"
                      >
                        {c.studentId === activeProfile.studentId ? 'Sedang Aktif' : 'Buka Profil'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemovePinnedChild(c.studentId)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        title="Hapus dari daftar cepat perangkat ini"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start gap-3">
                <Building2 className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
                <div className="text-xs text-slate-600 space-y-1 leading-relaxed">
                  <p className="font-semibold text-slate-900">
                    Informasi Keamanan &amp; Hak Akses Portal Orang Tua
                  </p>
                  <p>
                    Portal Orang Tua bersifat baca-saja (read-only). Orang tua hanya dapat melihat profil anak yang terhubung,
                    nilai akademik tervalidasi, prestasi terpublikasi, serta mengunduh laporan hasil belajar resmi.
                    Data keuangan, data siswa lain, dan pengubahan nilai hanya dapat dilakukan oleh staf lembaga resmi.
                  </p>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Achievement Detail Modal */}
      {selectedAchievement && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#C8922B]">
                  {selectedAchievement.category} · {formatDateId(selectedAchievement.eventDate)}
                </p>
                <h3 className="text-lg font-bold text-slate-900 font-display mt-0.5">
                  {selectedAchievement.activityName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAchievement(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-xs space-y-2 text-slate-700">
              <p>
                Peringkat / Pencapaian:{' '}
                <strong className="text-teal-800">{RANK_LABELS[selectedAchievement.rank]}</strong>
              </p>
              <p>
                Tingkat Perlombaan:{' '}
                <strong className="text-slate-900">{LEVEL_LABELS[selectedAchievement.level]}</strong>
              </p>
              {selectedAchievement.organizer && (
                <p>
                  Penyelenggara: <strong className="text-slate-900">{selectedAchievement.organizer}</strong>
                </p>
              )}
              {selectedAchievement.notes && (
                <p>
                  Keterangan: <span className="text-slate-600">{selectedAchievement.notes}</span>
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              {selectedAchievement.publicAttachmentId ? (
                <button
                  type="button"
                  onClick={() => setViewAttachmentId(selectedAchievement.publicAttachmentId || null)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Lihat Foto / Sertifikat
                </button>
              ) : selectedAchievement.attachmentUrl ? (
                <a
                  href={selectedAchievement.attachmentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Buka Dokumen Bukti
                </a>
              ) : (
                <span className="text-xs text-slate-400">Belum ada dokumen foto / sertifikat terlampir</span>
              )}

              <button
                type="button"
                onClick={() => setSelectedAchievement(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Preview Modal */}
      {previewReport && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-6 space-y-4 shadow-xl my-6">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <p className="text-xs font-semibold text-teal-700">{activeProfile.institutionName}</p>
                <h3 className="text-lg font-bold text-slate-900 font-display">
                  Laporan Hasil Belajar · {previewReport.academicYearName} ({previewReport.semester})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewReport(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-lg p-3.5">
              <p>Nama Siswa: <strong className="text-slate-900">{activeProfile.fullName}</strong></p>
              <p>Kelas: <strong className="text-slate-900">{activeProfile.className}</strong></p>
              <p>Rata-rata Nilai: <strong className="font-mono-tabular text-teal-800">{previewReport.averageScore}</strong></p>
              <p>Hafalan: <strong className="font-mono-tabular text-slate-900">{previewReport.tahfidzAyat} ayat</strong></p>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                    <th className="py-2 px-3">Mata Pelajaran</th>
                    <th className="py-2 px-3 text-right">KKM</th>
                    <th className="py-2 px-3 text-right">Tugas</th>
                    <th className="py-2 px-3 text-right">Praktik</th>
                    <th className="py-2 px-3 text-right">Ujian</th>
                    <th className="py-2 px-3 text-right">Akhir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeProfile.publishedGrades
                    .filter(
                      (g) =>
                        g.academicYearId === previewReport.academicYearId &&
                        g.semester === previewReport.semester
                    )
                    .map((g) => (
                      <tr key={g.id}>
                        <td className="py-2 px-3 font-medium text-slate-900">{g.subjectName}</td>
                        <td className="py-2 px-3 text-right font-mono-tabular">{g.kkm}</td>
                        <td className="py-2 px-3 text-right font-mono-tabular">{g.taskScore}</td>
                        <td className="py-2 px-3 text-right font-mono-tabular">{g.practiceScore}</td>
                        <td className="py-2 px-3 text-right font-mono-tabular">{g.examScore}</td>
                        <td className="py-2 px-3 text-right font-mono-tabular font-bold text-teal-700">
                          {g.finalScore}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            {previewReport.homeroomNotes && (
              <div className="text-xs text-slate-700 bg-amber-50/60 border border-amber-200 rounded-lg p-3">
                <p className="font-semibold text-slate-900 mb-0.5">Catatan Wali Kelas:</p>
                <p>{previewReport.homeroomNotes}</p>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setPreviewReport(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => handleDownloadReportPdf(previewReport)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh PDF Rapor
              </button>
            </div>
          </div>
        </div>
      )}

      <AttachmentViewerModal
        attachmentId={viewAttachmentId}
        isPublicPortal
        title="Foto / Sertifikat Prestasi Siswa"
        onClose={() => setViewAttachmentId(null)}
      />
    </div>
  );
}
