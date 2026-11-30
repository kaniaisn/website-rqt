import { useEffect, useMemo, useState } from 'react';
import { Printer, FileText, FileSpreadsheet, Download } from 'lucide-react';
import { useData } from '../contexts/DataContext';
import { useAuth } from '../contexts/AuthContext';
import {
  INSTITUTION_LIST,
  INSTITUTION_NAME_MAP,
  LEVEL_LABELS,
  RANK_LABELS,
} from '../types';
import { computeStudentTahfidzSummary } from '../utils/quranData';
import {
  exportToCsv,
  exportToExcel,
  exportToPdf,
  formatDateId,
  formatRupiah,
} from '../utils/exportUtils';
import { recordActivityLog } from '../services/firestoreService';

export type ReportTab =
  | 'siswa'
  | 'prestasi'
  | 'tahfidz'
  | 'akademik'
  | 'keuangan'
  | 'pembayaran'
  | 'gabungan';

export function ReportsCenterPage({ initialTab }: { initialTab: ReportTab }) {
  const { userProfile } = useAuth();
  const {
    students,
    teachers,
    achievements,
    tahfidzRecords,
    tahfidzTargets,
    grades,
    financialTransactions,
    studentBills,
    institutions,
    selectedInstitution,
    canReadAcademic,
    canReadFinance,
    isSuperAdmin,
    showToast,
  } = useData();

  const [reportType, setReportType] = useState<ReportTab>(initialTab);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  useEffect(() => {
    setReportType(initialTab);
  }, [initialTab]);

  const matchInst = (instId: string) =>
    selectedInstitution === 'all' || instId === selectedInstitution;

  const matchDate = (d?: string) => {
    if (!d) return true;
    if (startDate && d < startDate) return false;
    if (endDate && d > endDate) return false;
    return true;
  };

  const reportPayload = useMemo(() => {
    const periodLabel =
      startDate || endDate ? `${startDate || 'Awal'} s/d ${endDate || 'Sekarang'}` : 'Semua Periode';

    if (reportType === 'siswa') {
      const list = students.filter((s) => matchInst(s.institutionId));
      return {
        title: 'Laporan Data Induk Siswa',
        periodLabel,
        columns: ['NIS', 'Nama Lengkap', 'L/P', 'Lembaga', 'Kelas', 'Orang Tua', 'Status'],
        rows: list.map((s) => [
          s.nis,
          s.fullName,
          s.gender,
          s.institutionId.toUpperCase(),
          s.className || '-',
          s.parentName || '-',
          s.status,
        ]),
        excelRows: list.map((s) => ({
          NIS: s.nis,
          NISN: s.nisn || '-',
          'Nama Lengkap': s.fullName,
          'Jenis Kelamin': s.gender,
          Lembaga: INSTITUTION_NAME_MAP[s.institutionId],
          Kelas: s.className || '-',
          'Orang Tua': s.parentName || '-',
          Telepon: s.parentPhone || '-',
          Status: s.status,
        })),
      };
    }

    if (reportType === 'prestasi') {
      const list = achievements.filter((a) => matchInst(a.institutionId) && matchDate(a.eventDate));
      return {
        title: 'Laporan Prestasi Siswa',
        periodLabel,
        columns: ['Tanggal', 'Nama Siswa', 'Lembaga', 'Kegiatan / Lomba', 'Bidang', 'Tingkat', 'Peringkat'],
        rows: list.map((a) => [
          formatDateId(a.eventDate),
          a.studentName || '-',
          a.institutionId.toUpperCase(),
          a.activityName,
          a.category,
          LEVEL_LABELS[a.level],
          RANK_LABELS[a.rank],
        ]),
        excelRows: list.map((a) => ({
          Tanggal: a.eventDate,
          'Nama Siswa': a.studentName || '-',
          Lembaga: INSTITUTION_NAME_MAP[a.institutionId],
          Kelas: a.className || '-',
          Kegiatan: a.activityName,
          Bidang: a.category,
          Tingkat: LEVEL_LABELS[a.level],
          Peringkat: RANK_LABELS[a.rank],
          Penyelenggara: a.organizer || '-',
        })),
      };
    }

    if (reportType === 'tahfidz') {
      const activeStudents = students.filter((s) => s.status === 'aktif' && matchInst(s.institutionId));
      const recs = tahfidzRecords.filter((r) => matchInst(r.institutionId) && matchDate(r.depositDate));
      const data = activeStudents.map((s) => ({
        s,
        sum: computeStudentTahfidzSummary(s.id, s.institutionId, s.classId, recs, tahfidzTargets),
      }));
      return {
        title: "Laporan Perkembangan Tahfidz Al-Qur'an",
        periodLabel,
        columns: ['Siswa', 'Lembaga', 'Kelas', 'Ayat Unik', 'Surah Tuntas', 'Estimasi Juz', 'Progres Target', 'Status'],
        rows: data.map(({ s, sum }) => [
          s.fullName,
          s.institutionId.toUpperCase(),
          s.className || '-',
          sum.uniqueAyahs,
          sum.completedSurahsCount,
          sum.juzEquivalent,
          `${sum.targetProgressPct}%`,
          sum.reachedTarget ? 'Mencapai Target' : 'Belum Tercapai',
        ]),
        excelRows: data.map(({ s, sum }) => ({
          NIS: s.nis,
          'Nama Siswa': s.fullName,
          Lembaga: INSTITUTION_NAME_MAP[s.institutionId],
          Kelas: s.className || '-',
          'Ayat Unik Tervalidasi': sum.uniqueAyahs,
          'Surah Tuntas': sum.completedSurahsCount,
          'Estimasi Juz': sum.juzEquivalent,
          'Sesi Murajaah': sum.murajaahSessions,
          'Progres (%)': sum.targetProgressPct,
          'Status Target': sum.reachedTarget ? 'Tercapai' : 'Belum Tercapai',
        })),
      };
    }

    if (reportType === 'akademik') {
      const list = grades.filter((g) => matchInst(g.institutionId));
      return {
        title: 'Laporan Nilai Akademik Siswa',
        periodLabel,
        columns: ['Siswa', 'Lembaga', 'Kelas', 'Mata Pelajaran', 'Semester', 'Tugas', 'Praktik', 'Ujian', 'Nilai Akhir'],
        rows: list.map((g) => [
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
        excelRows: list.map((g) => ({
          Siswa: g.studentName || '-',
          Lembaga: INSTITUTION_NAME_MAP[g.institutionId],
          Kelas: g.className || '-',
          'Tahun Ajaran': g.academicYearName || '-',
          Semester: g.semester,
          'Mata Pelajaran': g.subjectName || '-',
          Tugas: g.taskScore,
          Praktik: g.practiceScore,
          Ujian: g.examScore,
          'Nilai Akhir': g.finalScore,
        })),
      };
    }

    if (reportType === 'keuangan') {
      const list = financialTransactions.filter(
        (t) => t.status === 'sah' && matchInst(t.institutionId) && matchDate(t.transactionDate)
      );
      return {
        title: 'Laporan Keuangan Lembaga',
        periodLabel,
        columns: ['No. Transaksi', 'Tanggal', 'Lembaga', 'Jenis', 'Kategori', 'Keterangan', 'Nominal'],
        rows: list.map((t) => [
          t.transactionNumber,
          formatDateId(t.transactionDate),
          t.institutionId.toUpperCase(),
          t.type === 'pemasukan' ? 'Pemasukan' : 'Pengeluaran',
          t.categoryName,
          t.description || '-',
          formatRupiah(t.amount),
        ]),
        excelRows: list.map((t) => ({
          'No. Transaksi': t.transactionNumber,
          Tanggal: t.transactionDate,
          Lembaga: INSTITUTION_NAME_MAP[t.institutionId],
          Jenis: t.type,
          Kategori: t.categoryName,
          Keterangan: t.description || '-',
          Nominal: t.amount,
          Metode: t.paymentMethod,
          Petugas: t.officerName,
        })),
      };
    }

    if (reportType === 'pembayaran') {
      const list = studentBills.filter((b) => matchInst(b.institutionId));
      return {
        title: 'Laporan Pembayaran & Tagihan Siswa',
        periodLabel,
        columns: ['NIS', 'Siswa', 'Lembaga', 'Jenis Tagihan', 'Periode', 'Tagihan', 'Terbayar', 'Sisa', 'Status'],
        rows: list.map((b) => [
          b.nis || '-',
          b.studentName || '-',
          b.institutionId.toUpperCase(),
          b.billTypeName,
          b.period || '-',
          formatRupiah(b.billAmount),
          formatRupiah(b.paidAmount),
          formatRupiah(b.remainingAmount),
          b.status.replace('_', ' '),
        ]),
        excelRows: list.map((b) => ({
          NIS: b.nis || '-',
          Siswa: b.studentName || '-',
          Lembaga: INSTITUTION_NAME_MAP[b.institutionId],
          Kelas: b.className || '-',
          'Jenis Tagihan': b.billTypeName,
          Periode: b.period || '-',
          Tagihan: b.billAmount,
          Terbayar: b.paidAmount,
          Sisa: b.remainingAmount,
          Status: b.status,
        })),
      };
    }

    // Gabungan Seluruh Lembaga
    const combinedRows = INSTITUTION_LIST.filter((i) => matchInst(i.id)).map((inst) => {
      const st = students.filter((s) => s.institutionId === inst.id && s.status === 'aktif');
      const tc = teachers.filter((t) => t.institutionId === inst.id && t.status === 'aktif');
      const ach = achievements.filter((a) => a.institutionId === inst.id && matchDate(a.eventDate));
      const gr = grades.filter((g) => g.institutionId === inst.id);
      const avgGr = gr.length > 0 ? (gr.reduce((a, b) => a + b.finalScore, 0) / gr.length).toFixed(1) : '0';
      const openBal = institutions.find((x) => x.id === inst.id)?.openingBalance || 0;
      const trx = financialTransactions.filter(
        (t) => t.institutionId === inst.id && t.status === 'sah' && matchDate(t.transactionDate)
      );
      const inc = trx.filter((t) => t.type === 'pemasukan').reduce((a, b) => a + b.amount, 0);
      const exp = trx.filter((t) => t.type === 'pengeluaran').reduce((a, b) => a + b.amount, 0);
      return {
        name: inst.name,
        students: st.length,
        teachers: tc.length,
        achievements: ach.length,
        avgGrade: avgGr,
        income: inc,
        expense: exp,
        balance: openBal + inc - exp,
      };
    });

    return {
      title: "Laporan Gabungan Yayasan Rumah Qur'an Temi",
      periodLabel,
      columns: ['Lembaga', 'Siswa Aktif', 'Guru', 'Prestasi', 'Rata-rata Nilai', 'Pemasukan', 'Pengeluaran', 'Saldo Akhir'],
      rows: combinedRows.map((r) => [
        r.name,
        r.students,
        r.teachers,
        r.achievements,
        r.avgGrade,
        canReadFinance ? formatRupiah(r.income) : '-',
        canReadFinance ? formatRupiah(r.expense) : '-',
        canReadFinance ? formatRupiah(r.balance) : '-',
      ]),
      excelRows: combinedRows.map((r) => ({
        Lembaga: r.name,
        'Siswa Aktif': r.students,
        Guru: r.teachers,
        Prestasi: r.achievements,
        'Rata-rata Nilai': r.avgGrade,
        Pemasukan: canReadFinance ? r.income : 0,
        Pengeluaran: canReadFinance ? r.expense : 0,
        'Saldo Akhir': canReadFinance ? r.balance : 0,
      })),
    };
  }, [
    reportType,
    students,
    teachers,
    achievements,
    tahfidzRecords,
    tahfidzTargets,
    grades,
    financialTransactions,
    studentBills,
    institutions,
    selectedInstitution,
    startDate,
    endDate,
    canReadFinance,
  ]);

  const handleExport = async (fmt: 'pdf' | 'excel' | 'csv') => {
    const fileName = `${reportPayload.title.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}`;
    if (fmt === 'pdf') {
      exportToPdf({
        title: reportPayload.title,
        institutionScope: selectedInstitution,
        periodLabel: reportPayload.periodLabel,
        columns: reportPayload.columns,
        rows: reportPayload.rows,
        fileName,
      });
    } else if (fmt === 'excel') {
      exportToExcel(reportPayload.excelRows, fileName, 'Laporan');
    } else {
      exportToCsv(reportPayload.excelRows, fileName);
    }

    if (userProfile) {
      await recordActivityLog({
        institutionId: selectedInstitution,
        userId: userProfile.uid,
        userName: userProfile.displayName,
        userRole: userProfile.role,
        action: 'EXPORT',
        module: 'Pusat Laporan',
        description: `Mengunduh ${reportPayload.title} dalam format ${fmt.toUpperCase()}`,
      });
    }
    showToast('info', 'Laporan Diunduh', `${reportPayload.title} (${fmt.toUpperCase()})`);
  };

  const availableTabs: Array<{ id: ReportTab; label: string; visible: boolean }> = [
    { id: 'siswa', label: '1. Data Siswa', visible: true },
    { id: 'prestasi', label: '2. Prestasi Siswa', visible: canReadAcademic },
    { id: 'tahfidz', label: '3. Tahfidz Al-Qur\'an', visible: canReadAcademic },
    { id: 'akademik', label: '4. Nilai Akademik', visible: canReadAcademic },
    { id: 'keuangan', label: '5. Keuangan', visible: canReadFinance },
    { id: 'pembayaran', label: '6. Pembayaran Siswa', visible: canReadFinance },
    { id: 'gabungan', label: '7. Gabungan Lembaga', visible: isSuperAdmin || userProfile?.role === 'kepala_lembaga' },
  ];

  return (
    <div className="space-y-5">
      {/* Control Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 font-display">
              Pusat Laporan Terintegrasi
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Unduh laporan resmi beridentitas Rumah Qur&apos;an Temi dalam format PDF, Excel, CSV, atau cetak langsung.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak
            </button>
            <button
              type="button"
              onClick={() => handleExport('pdf')}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              Unduh PDF
            </button>
            <button
              type="button"
              onClick={() => handleExport('excel')}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700" />
              Ekspor Excel
            </button>
            <button
              type="button"
              onClick={() => handleExport('csv')}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor CSV
            </button>
          </div>
        </div>

        {/* Report Type Selector & Period */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
          {availableTabs
            .filter((t) => t.visible)
            .map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setReportType(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  reportType === t.id
                    ? 'bg-teal-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}

          <div className="ml-auto flex items-center gap-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Dari Tanggal"
              className="h-8 px-2 rounded-md border border-slate-200 text-xs"
            />
            <span className="text-xs text-slate-400">s/d</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="Sampai Tanggal"
              className="h-8 px-2 rounded-md border border-slate-200 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Print-ready Report Document Preview */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        {/* Institutional Letterhead */}
        <div className="border-b-2 border-[#C8922B] pb-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-base font-bold text-slate-900 font-display">
              YAYASAN PENDIDIKAN RUMAH QUR&apos;AN TEMI
            </p>
            <p className="text-xs font-semibold text-teal-800 mt-0.5">
              {INSTITUTION_NAME_MAP[selectedInstitution]}
            </p>
          </div>
          <div className="text-right text-xs text-slate-500">
            <p className="font-semibold text-slate-900">{reportPayload.title}</p>
            <p>Periode: {reportPayload.periodLabel}</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700">
                {reportPayload.columns.map((col) => (
                  <th key={col} className="py-2.5 px-3 whitespace-nowrap">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reportPayload.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={reportPayload.columns.length}
                    className="py-10 text-center text-sm text-slate-500"
                  >
                    Belum ada data untuk laporan ini pada filter lembaga &amp; periode yang dipilih.
                  </td>
                </tr>
              ) : (
                reportPayload.rows.map((row, idx) => (
                  <tr key={idx}>
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="py-2.5 px-3 text-slate-700 font-mono-tabular">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>Total baris data: {reportPayload.rows.length}</span>
          <span>
            Dicetak oleh {userProfile?.displayName} pada{' '}
            {new Date().toLocaleDateString('id-ID', {
              day: '2-digit',
              month: 'long',
              year: 'numeric',
            })}
          </span>
        </div>
      </div>
    </div>
  );
}
