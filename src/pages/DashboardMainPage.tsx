import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  AreaChart,
  Area,
  LineChart,
  Line,
  Legend,
} from 'recharts';
import {
  Users,
  UserCheck,
  Award,
  BookOpen,
  GraduationCap,
  TrendingUp,
  TrendingDown,
  Wallet,
  Sparkles,
} from 'lucide-react';
import { useData } from '../contexts/DataContext';
import { useAuth } from '../contexts/AuthContext';
import { INSTITUTION_LIST, INSTITUTION_NAME_MAP, InstitutionId, NavSection } from '../types';
import { computeStudentTahfidzSummary } from '../utils/quranData';
import { formatNumber, formatRupiah } from '../utils/exportUtils';
import { loadDemoDataset, recordActivityLog } from '../services/firestoreService';

const MONTH_OPTIONS = [
  { value: 'all', label: 'Semua Bulan' },
  { value: '01', label: 'Januari' },
  { value: '02', label: 'Februari' },
  { value: '03', label: 'Maret' },
  { value: '04', label: 'April' },
  { value: '05', label: 'Mei' },
  { value: '06', label: 'Juni' },
  { value: '07', label: 'Juli' },
  { value: '08', label: 'Agustus' },
  { value: '09', label: 'September' },
  { value: '10', label: 'Oktober' },
  { value: '11', label: 'November' },
  { value: '12', label: 'Desember' },
];

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

interface DashboardMainPageProps {
  mode: 'utama' | 'lembaga';
  onNavigate: (section: NavSection) => void;
}

export function DashboardMainPage({ mode, onNavigate }: DashboardMainPageProps) {
  const { userProfile } = useAuth();
  const {
    loading,
    institutions,
    academicYears,
    students,
    teachers,
    achievements,
    tahfidzRecords,
    tahfidzTargets,
    grades,
    financialTransactions,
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
    isSuperAdmin,
    canReadFinance,
    canReadAcademic,
    showToast,
  } = useData();

  const [seedingDemo, setSeedingDemo] = useState(false);

  const matchInst = (instId: string) =>
    selectedInstitution === 'all' || instId === selectedInstitution;

  const matchDatePeriod = (dateStr?: string) => {
    if (!dateStr) return true;
    const parts = dateStr.split('-');
    if (parts.length < 2) return true;
    const [y, m] = parts;
    if (selectedYear !== 'all' && y !== selectedYear) return false;
    if (selectedMonth !== 'all' && m !== selectedMonth) return false;
    return true;
  };

  // Available years extracted from academicYears + data + current year
  const yearOptions = useMemo(() => {
    const years = new Set<string>([String(new Date().getFullYear()), '2026', '2025']);
    academicYears.forEach((ay) => {
      const matches = (ay.name || '').match(/\d{4}/g);
      matches?.forEach((yr) => years.add(yr));
    });
    achievements.forEach((a) => a.eventDate && years.add(a.eventDate.slice(0, 4)));
    tahfidzRecords.forEach((r) => r.depositDate && years.add(r.depositDate.slice(0, 4)));
    financialTransactions.forEach((t) => t.transactionDate && years.add(t.transactionDate.slice(0, 4)));
    return Array.from(years).sort().reverse();
  }, [academicYears, achievements, tahfidzRecords, financialTransactions]);

  const activeAcademicYear = useMemo(
    () => academicYears.find((y) => y.isActive) || academicYears[0],
    [academicYears]
  );

  // Core KPI Calculations
  const kpis = useMemo(() => {
    const activeStudents = students.filter((s) => s.status === 'aktif' && matchInst(s.institutionId));
    const totalStudents = activeStudents.length;
    const tkqStudents = students.filter((s) => s.status === 'aktif' && s.institutionId === 'tkq').length;
    const sditStudents = students.filter((s) => s.status === 'aktif' && s.institutionId === 'sdit').length;
    const mdtuStudents = students.filter((s) => s.status === 'aktif' && s.institutionId === 'mdtu').length;

    const totalTeachers = teachers.filter((t) => t.status === 'aktif' && matchInst(t.institutionId)).length;

    const filteredAchievements = achievements.filter(
      (a) => matchInst(a.institutionId) && matchDatePeriod(a.eventDate)
    );

    // Tahfidz Target Attainment (deduplicated per student)
    const filteredRecords = tahfidzRecords.filter(
      (r) => matchInst(r.institutionId) && matchDatePeriod(r.depositDate)
    );
    let reachedTargetCount = 0;
    if (canReadAcademic) {
      for (const st of activeStudents) {
        const sum = computeStudentTahfidzSummary(
          st.id,
          st.institutionId,
          st.classId,
          filteredRecords,
          tahfidzTargets
        );
        if (sum.reachedTarget) reachedTargetCount += 1;
      }
    }

    // Grades average
    const filteredGrades = grades.filter((g) => {
      if (!matchInst(g.institutionId)) return false;
      if (selectedAcademicYearId !== 'all' && g.academicYearId !== selectedAcademicYearId) return false;
      if (selectedSemester !== 'all' && g.semester !== selectedSemester) return false;
      return true;
    });
    const avgGrade =
      filteredGrades.length > 0
        ? Number(
            (
              filteredGrades.reduce((acc, g) => acc + (g.finalScore || 0), 0) /
              filteredGrades.length
            ).toFixed(1)
          )
        : 0;

    // Finance (only valid 'sah' transactions, excluding 'dibatalkan')
    const validTrx = financialTransactions.filter(
      (t) => t.status === 'sah' && matchInst(t.institutionId) && matchDatePeriod(t.transactionDate)
    );
    const totalIncome = validTrx
      .filter((t) => t.type === 'pemasukan')
      .reduce((acc, t) => acc + t.amount, 0);
    const totalExpense = validTrx
      .filter((t) => t.type === 'pengeluaran')
      .reduce((acc, t) => acc + t.amount, 0);
    const openingBalance = institutions
      .filter((i) => matchInst(i.id))
      .reduce((acc, i) => acc + (i.openingBalance || 0), 0);

    const balance = openingBalance + totalIncome - totalExpense;

    return {
      totalStudents,
      tkqStudents,
      sditStudents,
      mdtuStudents,
      totalTeachers,
      achievementsCount: filteredAchievements.length,
      reachedTargetCount,
      avgGrade,
      totalIncome,
      totalExpense,
      balance,
      openingBalance,
    };
  }, [
    students,
    teachers,
    achievements,
    tahfidzRecords,
    tahfidzTargets,
    grades,
    financialTransactions,
    institutions,
    selectedInstitution,
    selectedAcademicYearId,
    selectedSemester,
    selectedMonth,
    selectedYear,
    canReadAcademic,
  ]);

  // Chart 1: Siswa per Lembaga
  const chartStudentsByInst = useMemo(
    () =>
      INSTITUTION_LIST.filter((i) => matchInst(i.id)).map((inst) => ({
        name: inst.code,
        fullName: inst.name,
        Aktif: students.filter((s) => s.institutionId === inst.id && s.status === 'aktif').length,
        Lulus: students.filter((s) => s.institutionId === inst.id && s.status === 'lulus').length,
      })),
    [students, selectedInstitution]
  );

  // Chart 2: Perkembangan Prestasi per Bulan
  const chartAchievementsMonthly = useMemo(() => {
    const targetYear = selectedYear === 'all' ? String(new Date().getFullYear()) : selectedYear;
    return SHORT_MONTHS.map((label, idx) => {
      const m = String(idx + 1).padStart(2, '0');
      const count = achievements.filter(
        (a) =>
          matchInst(a.institutionId) &&
          a.eventDate?.startsWith(`${targetYear}-${m}`)
      ).length;
      return { bulan: label, Prestasi: count };
    });
  }, [achievements, selectedInstitution, selectedYear]);

  // Chart 3: Perkembangan Hafalan Al-Qur'an per Bulan (ayat tervalidasi)
  const chartTahfidzMonthly = useMemo(() => {
    const targetYear = selectedYear === 'all' ? String(new Date().getFullYear()) : selectedYear;
    return SHORT_MONTHS.map((label, idx) => {
      const m = String(idx + 1).padStart(2, '0');
      const recs = tahfidzRecords.filter(
        (r) =>
          matchInst(r.institutionId) &&
          r.achievementStatus === 'tervalidasi' &&
          r.depositDate?.startsWith(`${targetYear}-${m}`)
      );
      const ayat = recs
        .filter((r) => r.activityType !== 'murajaah')
        .reduce((acc, r) => acc + (r.ayahCount || 0), 0);
      const setoran = recs.length;
      return { bulan: label, Ayat: ayat, Setoran: setoran };
    });
  }, [tahfidzRecords, selectedInstitution, selectedYear]);

  // Chart 4: Rata-rata Nilai Akademik Setiap Lembaga
  const chartGradesByInst = useMemo(() => {
    return INSTITUTION_LIST.filter((i) => matchInst(i.id)).map((inst) => {
      const list = grades.filter((g) => {
        if (g.institutionId !== inst.id) return false;
        if (selectedAcademicYearId !== 'all' && g.academicYearId !== selectedAcademicYearId) return false;
        if (selectedSemester !== 'all' && g.semester !== selectedSemester) return false;
        return true;
      });
      const avg =
        list.length > 0
          ? Number((list.reduce((acc, g) => acc + g.finalScore, 0) / list.length).toFixed(1))
          : 0;
      return { name: inst.code, RataRata: avg, JumlahNilai: list.length };
    });
  }, [grades, selectedInstitution, selectedAcademicYearId, selectedSemester]);

  // Chart 5: Pemasukan dan Pengeluaran per Bulan
  const chartFinanceMonthly = useMemo(() => {
    const targetYear = selectedYear === 'all' ? String(new Date().getFullYear()) : selectedYear;
    return SHORT_MONTHS.map((label, idx) => {
      const m = String(idx + 1).padStart(2, '0');
      const monthTrx = financialTransactions.filter(
        (t) =>
          t.status === 'sah' &&
          matchInst(t.institutionId) &&
          t.transactionDate?.startsWith(`${targetYear}-${m}`)
      );
      const pemasukan = monthTrx
        .filter((t) => t.type === 'pemasukan')
        .reduce((acc, t) => acc + t.amount, 0);
      const pengeluaran = monthTrx
        .filter((t) => t.type === 'pengeluaran')
        .reduce((acc, t) => acc + t.amount, 0);
      return { bulan: label, Pemasukan: pemasukan, Pengeluaran: pengeluaran };
    });
  }, [financialTransactions, selectedInstitution, selectedYear]);

  // Comparison Table per Institution (for Ringkasan Seluruh Lembaga)
  const institutionSummaries = useMemo(() => {
    return INSTITUTION_LIST.map((inst) => {
      const st = students.filter((s) => s.institutionId === inst.id && s.status === 'aktif');
      const tc = teachers.filter((t) => t.institutionId === inst.id && t.status === 'aktif');
      const ach = achievements.filter((a) => a.institutionId === inst.id && matchDatePeriod(a.eventDate));
      const gr = grades.filter((g) => g.institutionId === inst.id);
      const avgGr =
        gr.length > 0 ? (gr.reduce((a, b) => a + b.finalScore, 0) / gr.length).toFixed(1) : '-';

      let reached = 0;
      for (const s of st) {
        const sum = computeStudentTahfidzSummary(
          s.id,
          inst.id as InstitutionId,
          s.classId,
          tahfidzRecords,
          tahfidzTargets
        );
        if (sum.reachedTarget) reached += 1;
      }

      const instDoc = institutions.find((i) => i.id === inst.id);
      const openBal = instDoc?.openingBalance || 0;
      const trx = financialTransactions.filter(
        (t) => t.institutionId === inst.id && t.status === 'sah' && matchDatePeriod(t.transactionDate)
      );
      const inc = trx.filter((t) => t.type === 'pemasukan').reduce((a, b) => a + b.amount, 0);
      const exp = trx.filter((t) => t.type === 'pengeluaran').reduce((a, b) => a + b.amount, 0);

      return {
        ...inst,
        headName: instDoc?.headName || '-',
        studentsCount: st.length,
        teachersCount: tc.length,
        achievementsCount: ach.length,
        tahfidzReached: reached,
        avgGrade: avgGr,
        income: inc,
        expense: exp,
        balance: openBal + inc - exp,
      };
    });
  }, [
    students,
    teachers,
    achievements,
    grades,
    tahfidzRecords,
    tahfidzTargets,
    institutions,
    financialTransactions,
    selectedMonth,
    selectedYear,
  ]);

  const handleLoadDemo = async () => {
    if (!userProfile) return;
    setSeedingDemo(true);
    try {
      await loadDemoDataset(userProfile.uid, userProfile.displayName);
      await recordActivityLog({
        institutionId: 'all',
        userId: userProfile.uid,
        userName: userProfile.displayName,
        userRole: userProfile.role,
        action: 'SETTINGS',
        module: 'Mode Demo',
        description: 'Memuat paket data contoh (Mode Demo) untuk simulasi sistem',
      });
      showToast('success', 'Data Contoh Dimuat', 'Data simulasi 3 lembaga berhasil ditambahkan ke database.');
    } catch {
      showToast('error', 'Gagal Memuat Data Contoh', 'Periksa izin akun atau koneksi internet.');
    } finally {
      setSeedingDemo(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-16 bg-white border border-slate-200 rounded-xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="h-28 bg-white border border-slate-200 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Title & Global Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 font-display">
            {mode === 'lembaga'
              ? 'Ringkasan Komparatif Seluruh Lembaga'
              : `Dashboard Utama · ${INSTITUTION_NAME_MAP[selectedInstitution]}`}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {activeAcademicYear
              ? `Tahun Ajaran Aktif: ${activeAcademicYear.name} (${activeAcademicYear.semester}) · `
              : ''}
            Data aktual tersinkronisasi langsung dari database Cloud Firestore.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isSuperAdmin && (
            <select
              aria-label="Filter Lembaga"
              value={selectedInstitution}
              onChange={(e) => setSelectedInstitution(e.target.value as typeof selectedInstitution)}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700"
            >
              <option value="all">Semua Lembaga</option>
              {INSTITUTION_LIST.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.shortName}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Filter Tahun Ajaran"
            value={selectedAcademicYearId}
            onChange={(e) => setSelectedAcademicYearId(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700"
          >
            <option value="all">Semua Tahun Ajaran</option>
            {academicYears.map((ay) => (
              <option key={ay.id} value={ay.id}>
                TA {ay.name} ({ay.semester})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Semester"
            value={selectedSemester}
            onChange={(e) => setSelectedSemester(e.target.value as 'all' | 'Ganjil' | 'Genap')}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700"
          >
            <option value="all">Semua Semester</option>
            <option value="Ganjil">Semester Ganjil</option>
            <option value="Genap">Semester Genap</option>
          </select>

          <select
            aria-label="Filter Bulan"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700"
          >
            {MONTH_OPTIONS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Tahun"
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 tabular-nums"
          >
            <option value="all">Semua Tahun</option>
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                Tahun {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Empty Database Helper Banner (Mode Demo Option — strictly marked) */}
      {students.length === 0 && isSuperAdmin && (
        <div className="bg-teal-50/70 border border-teal-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-teal-950">
              Database Operasional Masih Kosong
            </p>
            <p className="text-xs text-teal-800 mt-1 leading-relaxed">
              Anda dapat langsung mengisi data master kelas dan siswa melalui menu Data Master, atau
              memuat dataset simulasi bertanda [DEMO] untuk menguji grafik dan laporan.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('master-siswa')}
              className="px-3.5 py-2 rounded-lg border border-teal-700 text-teal-800 bg-white text-xs font-semibold hover:bg-teal-50 cursor-pointer whitespace-nowrap"
            >
              Tambah Data Siswa
            </button>
            <button
              type="button"
              onClick={handleLoadDemo}
              disabled={seedingDemo}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {seedingDemo ? 'Memuat...' : 'Muat Data Contoh (Mode Demo)'}
            </button>
          </div>
        </div>
      )}

      {/* 11 Stat Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Seluruh Siswa"
          value={formatNumber(kpis.totalStudents)}
          sub="Siswa berstatus aktif"
          icon={Users}
          accent="teal"
        />
        {(selectedInstitution === 'all' || selectedInstitution === 'tkq') && (
          <StatCard
            label="Siswa TKQ"
            value={formatNumber(kpis.tkqStudents)}
            sub="TKQ Rumah Qur'an Temi"
            icon={Users}
            accent="slate"
          />
        )}
        {(selectedInstitution === 'all' || selectedInstitution === 'sdit') && (
          <StatCard
            label="Siswa SDIT"
            value={formatNumber(kpis.sditStudents)}
            sub="SDIT H. Maksudi Temi"
            icon={Users}
            accent="slate"
          />
        )}
        {(selectedInstitution === 'all' || selectedInstitution === 'mdtu') && (
          <StatCard
            label="Siswa MDTU"
            value={formatNumber(kpis.mdtuStudents)}
            sub="MDTU Qur'ani Temi"
            icon={Users}
            accent="slate"
          />
        )}

        {canReadAcademic && (
          <>
            <StatCard
              label="Total Guru & Tendik"
              value={formatNumber(kpis.totalTeachers)}
              sub="Pendidik aktif terdaftar"
              icon={UserCheck}
              accent="teal"
            />
            <StatCard
              label="Jumlah Prestasi Siswa"
              value={formatNumber(kpis.achievementsCount)}
              sub="Capaian lomba & kejuaraan"
              icon={Award}
              accent="gold"
            />
            <StatCard
              label="Capai Target Hafalan"
              value={formatNumber(kpis.reachedTargetCount)}
              sub="Siswa memenuhi target tahfidz"
              icon={BookOpen}
              accent="teal"
            />
            <StatCard
              label="Rata-rata Nilai Akademik"
              value={kpis.avgGrade > 0 ? String(kpis.avgGrade) : '0'}
              sub="Skala nilai akhir 0–100"
              icon={GraduationCap}
              accent="gold"
            />
          </>
        )}

        {canReadFinance && (
          <>
            <StatCard
              label="Total Pemasukan"
              value={formatRupiah(kpis.totalIncome)}
              sub="Transaksi sah periode terpilih"
              icon={TrendingUp}
              accent="teal"
            />
            <StatCard
              label="Total Pengeluaran"
              value={formatRupiah(kpis.totalExpense)}
              sub="Belanja & honor periode terpilih"
              icon={TrendingDown}
              accent="slate"
            />
            <StatCard
              label="Saldo Keuangan"
              value={formatRupiah(kpis.balance)}
              sub={`Termasuk saldo awal ${formatRupiah(kpis.openingBalance)}`}
              icon={Wallet}
              accent="gold"
            />
          </>
        )}
      </div>

      {/* Ringkasan Seluruh Lembaga Table */}
      {mode === 'lembaga' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Perbandingan Kinerja Tiga Lembaga
            </h3>
            <span className="text-xs text-slate-500">Rekap real-time lintas modul</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Lembaga</th>
                  <th className="py-3 px-4">Kepala Lembaga</th>
                  <th className="py-3 px-4 text-right">Siswa Aktif</th>
                  {canReadAcademic && <th className="py-3 px-4 text-right">Guru</th>}
                  {canReadAcademic && <th className="py-3 px-4 text-right">Prestasi</th>}
                  {canReadAcademic && <th className="py-3 px-4 text-right">Capai Tahfidz</th>}
                  {canReadAcademic && <th className="py-3 px-4 text-right">Rata-rata Nilai</th>}
                  {canReadFinance && <th className="py-3 px-4 text-right">Saldo Keuangan</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {institutionSummaries.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {row.name}
                      <span className="block text-[11px] font-normal text-slate-500">{row.level}</span>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{row.headName}</td>
                    <td className="py-3 px-4 text-right font-mono-tabular">{row.studentsCount}</td>
                    {canReadAcademic && (
                      <td className="py-3 px-4 text-right font-mono-tabular">{row.teachersCount}</td>
                    )}
                    {canReadAcademic && (
                      <td className="py-3 px-4 text-right font-mono-tabular">{row.achievementsCount}</td>
                    )}
                    {canReadAcademic && (
                      <td className="py-3 px-4 text-right font-mono-tabular">{row.tahfidzReached}</td>
                    )}
                    {canReadAcademic && (
                      <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-teal-700">
                        {row.avgGrade}
                      </td>
                    )}
                    {canReadFinance && (
                      <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-slate-900">
                        {formatRupiah(row.balance)}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5 Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 1. Jumlah Siswa per Lembaga */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">
              1. Jumlah Siswa Berdasarkan Lembaga
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">Perbandingan siswa aktif dan alumni/lulus</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartStudentsByInst} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Aktif" fill="#0D9488" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Lulus" fill="#C8922B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2. Perkembangan Prestasi Siswa per Bulan */}
        {canReadAcademic && (
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="mb-4">
              <h3 className="text-sm font-semibold text-slate-900">
                2. Perkembangan Prestasi Siswa per Bulan
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Jumlah prestasi yang dicapai sepanjang tahun {selectedYear === 'all' ? new Date().getFullYear() : selectedYear}
              </p>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartAchievementsMonthly} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="bulan" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="Prestasi"
                    stroke="#C8922B"
                    strokeWidth={2}
                    fill="#C8922B"
                    fillOpacity={0.18}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* 3. Perkembangan Hafalan Al-Qur'an */}
        {canReadAcademic && (
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="mb-4">
              <h3 className="text-sm font-semibold text-slate-900">
                3. Perkembangan Hafalan Al-Qur&apos;an
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Total ayat ziyadah/tasmi&apos; tervalidasi dan frekuensi setoran per bulan
              </p>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartTahfidzMonthly} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="bulan" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey="Ayat" stroke="#0D9488" strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="Setoran" stroke="#C8922B" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* 4. Rata-rata Nilai Akademik Setiap Lembaga */}
        {canReadAcademic && (
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="mb-4">
              <h3 className="text-sm font-semibold text-slate-900">
                4. Rata-rata Nilai Akademik Setiap Lembaga
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Nilai akhir berdasarkan bobot penilaian masing-masing lembaga
              </p>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartGradesByInst} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip />
                  <Bar dataKey="RataRata" name="Rata-rata Nilai" fill="#0F766E" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* 5. Pemasukan dan Pengeluaran per Bulan */}
        {canReadFinance && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 lg:col-span-2">
            <div className="mb-4">
              <h3 className="text-sm font-semibold text-slate-900">
                5. Pemasukan dan Pengeluaran Keuangan per Bulan
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Hanya menghitung transaksi berstatus sah (transaksi dibatalkan otomatis dikecualikan)
              </p>
            </div>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartFinanceMonthly} margin={{ top: 8, right: 16, left: 16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="bulan" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#475569' }}
                    tickFormatter={(v) => (v >= 1000000 ? `${(v / 1000000).toFixed(1)}jt` : String(v))}
                  />
                  <Tooltip formatter={(val) => formatRupiah(Number(val ?? 0))} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Pemasukan" fill="#0D9488" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Pengeluaran" fill="#64748B" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  accent,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: 'teal' | 'gold' | 'slate';
}) {
  const iconBox =
    accent === 'teal'
      ? 'bg-teal-50 text-teal-700'
      : accent === 'gold'
      ? 'bg-amber-50 text-[#C8922B]'
      : 'bg-slate-100 text-slate-600';

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4.5 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500 truncate">{label}</p>
        <p className="text-2xl font-bold text-slate-900 mt-1.5 font-mono-tabular truncate">
          {value}
        </p>
        <p className="text-[11px] text-slate-400 mt-1 truncate">{sub}</p>
      </div>
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${iconBox}`}>
        <Icon className="w-5 h-5" />
      </div>
    </div>
  );
}
