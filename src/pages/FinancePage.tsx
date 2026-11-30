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
  AreaChart,
  Area,
} from 'recharts';
import {
  Plus,
  Search,
  Wallet,
  TrendingUp,
  TrendingDown,
  Receipt,
  AlertTriangle,
  Eye,
  Upload,
  Ban,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  CheckCircle2,
} from 'lucide-react';
import { useData } from '../contexts/DataContext';
import { useAuth } from '../contexts/AuthContext';
import { formatFirestoreErrorMessage } from '../firebase';
import {
  FinancialTransaction,
  INSTITUTION_LIST,
  InstitutionId,
  PaymentMethod,
  StudentBill,
} from '../types';
import {
  createDocument,
  ensureInstitutionDocExists,
  generateDocId,
  recordActivityLog,
  recordStudentPaymentAtomic,
  updateDocument,
  uploadAttachment,
} from '../services/firestoreService';
import { processUploadFile } from '../utils/fileUpload';
import { exportToCsv, exportToExcel, exportToPdf, formatDateId, formatRupiah } from '../utils/exportUtils';
import { ConfirmModal } from '../components/ConfirmModal';
import { AttachmentViewerModal } from '../components/AttachmentViewerModal';
import { DataTablePagination } from '../components/DataTablePagination';
import { ModalFooter, ModalShell } from './MasterDataPage';

export type FinanceTab =
  | 'dashboard'
  | 'pemasukan'
  | 'pengeluaran'
  | 'pembayaran'
  | 'tunggakan'
  | 'laporan';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function FinancePage({ tab }: { tab: FinanceTab }) {
  const { userProfile } = useAuth();
  const {
    institutions,
    students,
    financialCategories,
    financialTransactions,
    studentBills,
    payments,
    selectedInstitution,
    isSuperAdmin,
    canWriteFinance,
    showToast,
  } = useData();

  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    setPage(1);
  }, [tab]);

  // Transaction Modal
  const [trxModal, setTrxModal] = useState(false);
  const [trxType, setTrxType] = useState<'pemasukan' | 'pengeluaran'>('pemasukan');
  const [trxFile, setTrxFile] = useState<File | null>(null);
  const [trxForm, setTrxForm] = useState({
    institutionId: (selectedInstitution === 'all' ? 'sdit' : selectedInstitution) as InstitutionId,
    transactionDate: new Date().toISOString().slice(0, 10),
    categoryName: '',
    description: '',
    amount: 0,
    paymentMethod: 'Tunai' as PaymentMethod,
    officerName: userProfile?.displayName || '',
  });

  // Bill Modal
  const [billModal, setBillModal] = useState(false);
  const [billForm, setBillForm] = useState({
    institutionId: (selectedInstitution === 'all' ? 'sdit' : selectedInstitution) as InstitutionId,
    studentId: '',
    billTypeName: 'SPP Bulanan',
    period: 'November 2026',
    billAmount: 250000,
    dueDate: new Date().toISOString().slice(0, 10),
  });

  // Payment Modal
  const [payModalBill, setPayModalBill] = useState<StudentBill | null>(null);
  const [payForm, setPayForm] = useState({
    amount: 0,
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'Tunai' as PaymentMethod,
    officerName: userProfile?.displayName || '',
    notes: '',
  });

  const [saving, setSaving] = useState(false);
  const [viewAttachmentId, setViewAttachmentId] = useState<string | null>(null);
  const [cancelTrx, setCancelTrx] = useState<FinancialTransaction | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const matchInst = (instId: string) =>
    selectedInstitution === 'all' || instId === selectedInstitution;

  const matchDateRange = (dateStr: string) => {
    if (startDate && dateStr < startDate) return false;
    if (endDate && dateStr > endDate) return false;
    return true;
  };

  // Core Finance Metrics (exclude status === 'dibatalkan')
  const metrics = useMemo(() => {
    const validTrx = financialTransactions.filter(
      (t) => t.status === 'sah' && matchInst(t.institutionId) && matchDateRange(t.transactionDate)
    );
    const totalIncome = validTrx
      .filter((t) => t.type === 'pemasukan')
      .reduce((a, b) => a + b.amount, 0);
    const totalExpense = validTrx
      .filter((t) => t.type === 'pengeluaran')
      .reduce((a, b) => a + b.amount, 0);
    const openingBalance = institutions
      .filter((i) => matchInst(i.id))
      .reduce((a, b) => a + (b.openingBalance || 0), 0);
    const balance = openingBalance + totalIncome - totalExpense;

    const validPayments = payments.filter(
      (p) => p.status === 'sah' && matchInst(p.institutionId) && matchDateRange(p.paymentDate)
    );
    const totalStudentPayments = validPayments.reduce((a, b) => a + b.amount, 0);

    const arrearsBills = studentBills.filter(
      (b) => matchInst(b.institutionId) && b.status !== 'lunas'
    );
    const totalArrears = arrearsBills.reduce((a, b) => a + b.remainingAmount, 0);

    const year = String(new Date().getFullYear());
    const monthly = SHORT_MONTHS.map((label, idx) => {
      const m = String(idx + 1).padStart(2, '0');
      const mTrx = financialTransactions.filter(
        (t) =>
          t.status === 'sah' &&
          matchInst(t.institutionId) &&
          t.transactionDate?.startsWith(`${year}-${m}`)
      );
      return {
        bulan: label,
        Pemasukan: mTrx.filter((t) => t.type === 'pemasukan').reduce((a, b) => a + b.amount, 0),
        Pengeluaran: mTrx.filter((t) => t.type === 'pengeluaran').reduce((a, b) => a + b.amount, 0),
      };
    });

    const perInstitution = INSTITUTION_LIST.filter((i) => matchInst(i.id)).map((inst) => {
      const openBal = institutions.find((x) => x.id === inst.id)?.openingBalance || 0;
      const iTrx = validTrx.filter((t) => t.institutionId === inst.id);
      const inc = iTrx.filter((t) => t.type === 'pemasukan').reduce((a, b) => a + b.amount, 0);
      const exp = iTrx.filter((t) => t.type === 'pengeluaran').reduce((a, b) => a + b.amount, 0);
      const arr = studentBills
        .filter((b) => b.institutionId === inst.id && b.status !== 'lunas')
        .reduce((a, b) => a + b.remainingAmount, 0);
      return {
        id: inst.id,
        name: inst.name,
        openingBalance: openBal,
        income: inc,
        expense: exp,
        balance: openBal + inc - exp,
        arrears: arr,
      };
    });

    return {
      openingBalance,
      totalIncome,
      totalExpense,
      balance,
      totalStudentPayments,
      totalArrears,
      arrearsCount: arrearsBills.length,
      monthly,
      perInstitution,
    };
  }, [
    financialTransactions,
    institutions,
    payments,
    studentBills,
    selectedInstitution,
    startDate,
    endDate,
  ]);

  // Filtered Transactions
  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return financialTransactions
      .filter((t) => {
        if (!matchInst(t.institutionId)) return false;
        if (tab === 'pemasukan' && t.type !== 'pemasukan') return false;
        if (tab === 'pengeluaran' && t.type !== 'pengeluaran') return false;
        if (filterCategory !== 'all' && t.categoryName !== filterCategory) return false;
        if (!matchDateRange(t.transactionDate)) return false;
        if (
          q &&
          !t.transactionNumber.toLowerCase().includes(q) &&
          !(t.description || '').toLowerCase().includes(q) &&
          !t.categoryName.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate));
  }, [financialTransactions, selectedInstitution, tab, filterCategory, startDate, endDate, search]);

  const filteredBills = useMemo(() => {
    const q = search.trim().toLowerCase();
    return studentBills
      .filter((b) => {
        if (!matchInst(b.institutionId)) return false;
        if (tab === 'tunggakan' && b.status === 'lunas') return false;
        if (
          q &&
          !(b.studentName || '').toLowerCase().includes(q) &&
          !(b.nis || '').toLowerCase().includes(q) &&
          !b.billTypeName.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => (b.dueDate || '').localeCompare(a.dueDate || ''));
  }, [studentBills, selectedInstitution, tab, search]);

  const openNewTrx = (type: 'pemasukan' | 'pengeluaran') => {
    const defInst: InstitutionId = selectedInstitution === 'all' ? 'sdit' : selectedInstitution;
    const cats = financialCategories.filter((c) => c.type === type && c.isActive);
    setTrxType(type);
    setTrxFile(null);
    setTrxForm({
      institutionId: defInst,
      transactionDate: new Date().toISOString().slice(0, 10),
      categoryName: cats[0]?.name || (type === 'pemasukan' ? 'Donasi' : 'Belanja Operasional'),
      description: '',
      amount: 0,
      paymentMethod: 'Tunai',
      officerName: userProfile?.displayName || '',
    });
    setTrxModal(true);
  };

  const saveTrx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    if (Number(trxForm.amount) <= 0) {
      showToast('error', 'Nominal Tidak Valid', 'Nominal transaksi harus lebih dari 0.');
      return;
    }
    setSaving(true);
    try {
      let attachmentId: string | undefined;
      if (trxFile) {
        const processed = await processUploadFile(trxFile);
        attachmentId = await uploadAttachment({
          institutionId: trxForm.institutionId,
          module: 'transaction',
          fileName: processed.fileName,
          mimeType: processed.mimeType,
          dataUrl: processed.dataUrl,
          uploadedBy: userProfile.uid,
        });
      }

      if (userProfile.role === 'super_admin') {
        await ensureInstitutionDocExists(trxForm.institutionId);
      }

      const id = generateDocId('trx');
      const codeSuffix = String(Date.now()).slice(-5);
      const transactionNumber = `TRX-${trxForm.institutionId.toUpperCase()}-${trxForm.transactionDate.replace(/-/g, '')}-${codeSuffix}`;

      await createDocument('financial_transactions', id, {
        transactionNumber,
        institutionId: trxForm.institutionId,
        transactionDate: trxForm.transactionDate,
        type: trxType,
        categoryName: trxForm.categoryName,
        description: trxForm.description.trim(),
        amount: Number(trxForm.amount),
        paymentMethod: trxForm.paymentMethod,
        officerName: trxForm.officerName.trim() || userProfile.displayName,
        attachmentId,
        status: 'sah',
        createdBy: userProfile.uid,
      });

      await recordActivityLog({
        institutionId: trxForm.institutionId,
        userId: userProfile.uid,
        userName: userProfile.displayName,
        userRole: userProfile.role,
        action: 'CREATE',
        module: 'Keuangan',
        targetId: id,
        description: `Mencatat ${trxType} ${transactionNumber} (${trxForm.categoryName}) sebesar ${formatRupiah(Number(trxForm.amount))}`,
      });

      showToast('success', 'Transaksi Tersimpan', `${transactionNumber} · ${formatRupiah(Number(trxForm.amount))}`);
      setTrxModal(false);
    } catch (err) {
      showToast('error', 'Gagal Menyimpan Transaksi', formatFirestoreErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const confirmCancelTrx = async () => {
    if (!cancelTrx || !userProfile) return;
    setCancelling(true);
    try {
      await updateDocument('financial_transactions', cancelTrx.id, { status: 'dibatalkan' });
      await recordActivityLog({
        institutionId: cancelTrx.institutionId,
        userId: userProfile.uid,
        userName: userProfile.displayName,
        userRole: userProfile.role,
        action: 'UPDATE',
        module: 'Keuangan',
        targetId: cancelTrx.id,
        description: `Membatalkan transaksi ${cancelTrx.transactionNumber}`,
      });
      showToast('success', 'Transaksi Dibatalkan', 'Transaksi dikecualikan dari laporan saldo.');
      setCancelTrx(null);
    } catch (err) {
      showToast('error', 'Gagal Membatalkan Transaksi', formatFirestoreErrorMessage(err));
    } finally {
      setCancelling(false);
    }
  };

  const openNewBill = () => {
    const defInst: InstitutionId = selectedInstitution === 'all' ? 'sdit' : selectedInstitution;
    const firstStd = students.find((s) => s.institutionId === defInst && s.status === 'aktif');
    const billCats = financialCategories.filter((c) => c.type === 'tagihan_siswa' && c.isActive);
    setBillForm({
      institutionId: defInst,
      studentId: firstStd?.id || '',
      billTypeName: billCats[0]?.name || 'SPP Bulanan',
      period: new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }),
      billAmount: billCats[0]?.defaultAmount || 250000,
      dueDate: new Date().toISOString().slice(0, 10),
    });
    setBillModal(true);
  };

  const saveBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    const student = students.find((s) => s.id === billForm.studentId);
    if (!student) {
      showToast('error', 'Siswa Wajib Dipilih');
      return;
    }
    setSaving(true);
    try {
      const id = generateDocId('bill');
      const amt = Number(billForm.billAmount);
      await createDocument('student_bills', id, {
        institutionId: billForm.institutionId,
        studentId: student.id,
        studentName: student.fullName,
        nis: student.nis,
        classId: student.classId,
        className: student.className || '',
        billTypeName: billForm.billTypeName,
        period: billForm.period.trim(),
        billAmount: amt,
        paidAmount: 0,
        remainingAmount: amt,
        status: 'belum_lunas',
        dueDate: billForm.dueDate,
        createdBy: userProfile.uid,
      });
      showToast('success', 'Tagihan Siswa Dibuat', `${student.fullName} · ${formatRupiah(amt)}`);
      setBillModal(false);
    } catch (err) {
      showToast('error', 'Gagal Membuat Tagihan', formatFirestoreErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const submitStudentPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalBill || !userProfile) return;
    const amt = Number(payForm.amount);
    if (amt <= 0 || amt > payModalBill.remainingAmount) {
      showToast(
        'error',
        'Nominal Pembayaran Tidak Valid',
        `Maksimal pembayaran adalah ${formatRupiah(payModalBill.remainingAmount)}.`
      );
      return;
    }
    setSaving(true);
    try {
      await recordStudentPaymentAtomic({
        bill: payModalBill,
        amount: amt,
        paymentDate: payForm.paymentDate,
        paymentMethod: payForm.paymentMethod,
        officerName: payForm.officerName || userProfile.displayName,
        notes: payForm.notes,
        userId: userProfile.uid,
      });
      await recordActivityLog({
        institutionId: payModalBill.institutionId,
        userId: userProfile.uid,
        userName: userProfile.displayName,
        userRole: userProfile.role,
        action: 'CREATE',
        module: 'Pembayaran Siswa',
        targetId: payModalBill.id,
        description: `Mencatat pembayaran ${payModalBill.billTypeName} siswa ${payModalBill.studentName} sebesar ${formatRupiah(amt)}`,
      });
      showToast('success', 'Pembayaran Tercatat', 'Pembayaran masuk ke buku kas & status tagihan diperbarui.');
      setPayModalBill(null);
    } catch (err) {
      showToast('error', 'Gagal Mencatat Pembayaran', formatFirestoreErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleExportFinance = (format: 'excel' | 'csv' | 'pdf') => {
    const fileName = `Laporan_Keuangan_RQT_${new Date().toISOString().slice(0, 10)}`;
    if (format === 'pdf') {
      exportToPdf({
        title: 'Laporan Transaksi Keuangan',
        institutionScope: selectedInstitution,
        periodLabel: startDate || endDate ? `${startDate || 'Awal'} s/d ${endDate || 'Akhir'}` : 'Semua Periode',
        columns: ['No. Transaksi', 'Tanggal', 'Lembaga', 'Jenis', 'Kategori', 'Keterangan', 'Nominal', 'Status'],
        rows: filteredTransactions.map((t) => [
          t.transactionNumber,
          formatDateId(t.transactionDate),
          t.institutionId.toUpperCase(),
          t.type === 'pemasukan' ? 'Pemasukan' : 'Pengeluaran',
          t.categoryName,
          t.description || '-',
          formatRupiah(t.amount),
          t.status === 'sah' ? 'Sah' : 'Dibatalkan',
        ]),
        summaryLines: [
          { label: 'Saldo Awal', value: formatRupiah(metrics.openingBalance) },
          { label: 'Total Pemasukan Sah', value: formatRupiah(metrics.totalIncome) },
          { label: 'Total Pengeluaran Sah', value: formatRupiah(metrics.totalExpense) },
          { label: 'Saldo Akhir', value: formatRupiah(metrics.balance) },
        ],
        fileName,
      });
    } else {
      const rows = filteredTransactions.map((t) => ({
        'Nomor Transaksi': t.transactionNumber,
        Tanggal: t.transactionDate,
        Lembaga: t.institutionId.toUpperCase(),
        Jenis: t.type,
        Kategori: t.categoryName,
        Keterangan: t.description || '-',
        Nominal: t.amount,
        Metode: t.paymentMethod,
        Petugas: t.officerName,
        Status: t.status,
      }));
      if (format === 'excel') exportToExcel(rows, fileName, 'Keuangan');
      else exportToCsv(rows, fileName);
    }
    showToast('info', 'Laporan Keuangan Diunduh');
  };

  const activeList = tab === 'pembayaran' || tab === 'tunggakan' ? filteredBills : filteredTransactions;
  const paginatedList = useMemo(() => {
    const start = (page - 1) * pageSize;
    return activeList.slice(start, start + pageSize);
  }, [activeList, page]);

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 font-display">
            {tab === 'dashboard'
              ? 'Dashboard Keuangan Lembaga'
              : tab === 'pemasukan'
              ? 'Catatan Pemasukan Keuangan'
              : tab === 'pengeluaran'
              ? 'Catatan Pengeluaran Keuangan'
              : tab === 'pembayaran'
              ? 'Pembayaran Pendidikan Siswa'
              : tab === 'tunggakan'
              ? 'Daftar Tunggakan Pembayaran Siswa'
              : 'Laporan Keuangan Terperinci'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Rumus saldo: Saldo Awal + Total Pemasukan - Total Pengeluaran (transaksi dibatalkan otomatis dikecualikan).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canWriteFinance && (tab === 'pemasukan' || tab === 'dashboard') && (
            <button
              type="button"
              onClick={() => openNewTrx('pemasukan')}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Catat Pemasukan
            </button>
          )}
          {canWriteFinance && (tab === 'pengeluaran' || tab === 'dashboard') && (
            <button
              type="button"
              onClick={() => openNewTrx('pengeluaran')}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 text-slate-700" />
              Catat Pengeluaran
            </button>
          )}
          {canWriteFinance && (tab === 'pembayaran' || tab === 'tunggakan') && (
            <button
              type="button"
              onClick={openNewBill}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Buat Tagihan Siswa
            </button>
          )}
          {tab === 'laporan' && (
            <>
              <button
                type="button"
                onClick={() => handleExportFinance('excel')}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700" />
                Excel
              </button>
              <button
                type="button"
                onClick={() => handleExportFinance('csv')}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => handleExportFinance('pdf')}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-[#C8922B]" />
                PDF
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer no-print"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak
              </button>
            </>
          )}
        </div>
      </div>

      {/* Dashboard Keuangan View */}
      {tab === 'dashboard' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <FinanceCard label="Total Saldo" value={formatRupiah(metrics.balance)} sub={`Saldo Awal ${formatRupiah(metrics.openingBalance)}`} icon={Wallet} tone="gold" />
            <FinanceCard label="Total Pemasukan" value={formatRupiah(metrics.totalIncome)} sub="Transaksi sah" icon={TrendingUp} tone="teal" />
            <FinanceCard label="Total Pengeluaran" value={formatRupiah(metrics.totalExpense)} sub="Transaksi sah" icon={TrendingDown} tone="slate" />
            <FinanceCard label="Pembayaran Siswa" value={formatRupiah(metrics.totalStudentPayments)} sub="SPP & tagihan terbayar" icon={Receipt} tone="teal" />
            <FinanceCard label="Total Tunggakan" value={formatRupiah(metrics.totalArrears)} sub={`${metrics.arrearsCount} tagihan belum lunas`} icon={AlertTriangle} tone="red" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">
                Perbandingan Pemasukan &amp; Pengeluaran Bulanan
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metrics.monthly}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="bulan" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `${(v / 1000000).toFixed(1)}jt`} />
                    <Tooltip formatter={(val) => formatRupiah(Number(val ?? 0))} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="Pemasukan" fill="#0D9488" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Pengeluaran" fill="#64748B" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">
                Tren Arus Kas Pemasukan Bulanan
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={metrics.monthly}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="bulan" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `${(v / 1000000).toFixed(1)}jt`} />
                    <Tooltip formatter={(val) => formatRupiah(Number(val ?? 0))} />
                    <Area type="monotone" dataKey="Pemasukan" stroke="#0D9488" fill="#0D9488" fillOpacity={0.16} strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Rekap Keuangan Setiap Lembaga */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Rekap Keuangan Setiap Lembaga</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Lembaga</th>
                    <th className="py-3 px-4 text-right">Saldo Awal</th>
                    <th className="py-3 px-4 text-right">Total Pemasukan</th>
                    <th className="py-3 px-4 text-right">Total Pengeluaran</th>
                    <th className="py-3 px-4 text-right">Saldo Akhir</th>
                    <th className="py-3 px-4 text-right">Tunggakan Siswa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {metrics.perInstitution.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-semibold text-slate-900">{row.name}</td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-slate-600">
                        {formatRupiah(row.openingBalance)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-teal-700 font-medium">
                        {formatRupiah(row.income)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-slate-700">
                        {formatRupiah(row.expense)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular font-bold text-slate-900">
                        {formatRupiah(row.balance)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-[#C8922B] font-medium">
                        {formatRupiah(row.arrears)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Filter Row for non-dashboard tabs */}
      {tab !== 'dashboard' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3 no-print">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={
                tab === 'pembayaran' || tab === 'tunggakan'
                  ? 'Cari nama siswa, NIS, atau jenis tagihan...'
                  : 'Cari nomor transaksi, kategori, atau keterangan...'
              }
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 text-xs sm:text-sm"
            />
          </div>

          {(tab === 'pemasukan' || tab === 'pengeluaran' || tab === 'laporan') && (
            <>
              <select
                value={filterCategory}
                onChange={(e) => {
                  setFilterCategory(e.target.value);
                  setPage(1);
                }}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700"
              >
                <option value="all">Semua Kategori</option>
                {Array.from(new Set(financialTransactions.map((t) => t.categoryName))).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                aria-label="Dari Tanggal"
                className="h-9 px-2.5 rounded-lg border border-slate-200 text-xs"
              />
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                aria-label="Sampai Tanggal"
                className="h-9 px-2.5 rounded-lg border border-slate-200 text-xs"
              />
            </>
          )}
        </div>
      )}

      {/* Transactions Table (Pemasukan / Pengeluaran / Laporan) */}
      {(tab === 'pemasukan' || tab === 'pengeluaran' || tab === 'laporan') && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">No. Transaksi &amp; Tanggal</th>
                  <th className="py-3 px-4">Lembaga</th>
                  <th className="py-3 px-4">Kategori &amp; Keterangan</th>
                  <th className="py-3 px-4">Metode &amp; Petugas</th>
                  <th className="py-3 px-4 text-right">Nominal</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right no-print">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(paginatedList as FinancialTransaction[]).length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                      Belum ada transaksi keuangan pada filter yang dipilih.
                    </td>
                  </tr>
                ) : (
                  (paginatedList as FinancialTransaction[]).map((t) => (
                    <tr key={t.id} className={`hover:bg-slate-50/70 ${t.status === 'dibatalkan' ? 'opacity-55' : ''}`}>
                      <td className="py-3 px-4 font-mono-tabular text-xs">
                        <span className="font-semibold text-slate-900">{t.transactionNumber}</span>
                        <span className="block text-slate-400">{formatDateId(t.transactionDate)}</span>
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-teal-800">
                        {t.institutionId.toUpperCase()}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-medium text-slate-900 text-xs">
                          {t.type === 'pemasukan' ? 'Pemasukan' : 'Pengeluaran'} · {t.categoryName}
                        </span>
                        <span className="block text-xs text-slate-500">{t.description || '-'}</span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {t.paymentMethod}
                        <span className="block text-slate-400">{t.officerName}</span>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono-tabular font-bold ${
                          t.type === 'pemasukan' ? 'text-teal-700' : 'text-slate-900'
                        }`}
                      >
                        {t.type === 'pemasukan' ? '+' : '-'} {formatRupiah(t.amount)}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        <span className={t.status === 'sah' ? 'text-teal-700' : 'text-red-600'}>
                          {t.status === 'sah' ? 'Sah' : 'Dibatalkan'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap no-print">
                        {t.attachmentId && (
                          <button
                            type="button"
                            onClick={() => setViewAttachmentId(t.attachmentId || null)}
                            className="p-1.5 rounded-md text-slate-500 hover:text-teal-700 hover:bg-teal-50 cursor-pointer"
                            title="Lihat Bukti Transaksi"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        )}
                        {canWriteFinance && t.status === 'sah' && (
                          <button
                            type="button"
                            onClick={() => setCancelTrx(t)}
                            className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer ml-1"
                            title="Batalkan Transaksi"
                          >
                            <Ban className="w-4 h-4" />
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
            totalItems={filteredTransactions.length}
            pageSize={pageSize}
            currentPage={page}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Student Bills & Arrears Table */}
      {(tab === 'pembayaran' || tab === 'tunggakan') && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Siswa &amp; NIS</th>
                  <th className="py-3 px-4">Lembaga &amp; Kelas</th>
                  <th className="py-3 px-4">Tagihan &amp; Periode</th>
                  <th className="py-3 px-4 text-right">Nominal Tagihan</th>
                  <th className="py-3 px-4 text-right">Terbayar</th>
                  <th className="py-3 px-4 text-right">Sisa Tagihan</th>
                  <th className="py-3 px-4">Status</th>
                  {canWriteFinance && <th className="py-3 px-4 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(paginatedList as StudentBill[]).length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                      {tab === 'tunggakan'
                        ? 'Tidak ada tunggakan tagihan siswa saat ini.'
                        : 'Belum ada data tagihan siswa.'}
                    </td>
                  </tr>
                ) : (
                  (paginatedList as StudentBill[]).map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-900">{b.studentName}</span>
                        <span className="block text-[11px] font-mono-tabular text-slate-400">
                          NIS {b.nis || '-'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {b.institutionId.toUpperCase()} · {b.className || '-'}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span className="font-semibold text-slate-800">{b.billTypeName}</span>
                        <span className="block text-slate-500">{b.period || '-'}</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-slate-800">
                        {formatRupiah(b.billAmount)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-teal-700">
                        {formatRupiah(b.paidAmount)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular font-bold text-[#C8922B]">
                        {formatRupiah(b.remainingAmount)}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        <span
                          className={
                            b.status === 'lunas'
                              ? 'text-teal-700'
                              : b.status === 'sebagian'
                              ? 'text-[#C8922B]'
                              : 'text-red-600'
                          }
                        >
                          {b.status === 'lunas'
                            ? 'Lunas'
                            : b.status === 'sebagian'
                            ? 'Sebagian'
                            : 'Belum Lunas'}
                        </span>
                      </td>
                      {canWriteFinance && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {b.status !== 'lunas' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setPayModalBill(b);
                                setPayForm({
                                  amount: b.remainingAmount,
                                  paymentDate: new Date().toISOString().slice(0, 10),
                                  paymentMethod: 'Tunai',
                                  officerName: userProfile?.displayName || '',
                                  notes: '',
                                });
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Bayar
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">Selesai</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <DataTablePagination
            totalItems={filteredBills.length}
            pageSize={pageSize}
            currentPage={page}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* New Transaction Modal */}
      {trxModal && (
        <ModalShell
          title={trxType === 'pemasukan' ? 'Catat Pemasukan Baru' : 'Catat Pengeluaran Baru'}
          onClose={() => setTrxModal(false)}
        >
          <form onSubmit={saveTrx} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Lembaga *</label>
                <select
                  disabled={!isSuperAdmin}
                  value={trxForm.institutionId}
                  onChange={(e) => setTrxForm({ ...trxForm, institutionId: e.target.value as InstitutionId })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm disabled:bg-slate-100"
                >
                  {INSTITUTION_LIST.map((i) => (
                    <option key={i.id} value={i.id}>{i.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Transaksi *</label>
                <input
                  type="date"
                  required
                  value={trxForm.transactionDate}
                  onChange={(e) => setTrxForm({ ...trxForm, transactionDate: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori *</label>
                <select
                  required
                  value={trxForm.categoryName}
                  onChange={(e) => setTrxForm({ ...trxForm, categoryName: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  {financialCategories
                    .filter((c) => c.type === trxType && c.isActive)
                    .map((c) => (
                      <option key={c.id} value={c.name}>{c.name}</option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nominal (Rp) *</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={trxForm.amount || ''}
                  onChange={(e) => setTrxForm({ ...trxForm, amount: Number(e.target.value) })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Metode Pembayaran *</label>
                <select
                  value={trxForm.paymentMethod}
                  onChange={(e) => setTrxForm({ ...trxForm, paymentMethod: e.target.value as PaymentMethod })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="Tunai">Tunai</option>
                  <option value="Transfer Bank">Transfer Bank</option>
                  <option value="QRIS">QRIS</option>
                  <option value="Lainnya">Lainnya</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Petugas *</label>
                <input
                  required
                  value={trxForm.officerName}
                  onChange={(e) => setTrxForm({ ...trxForm, officerName: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Keterangan Transaksi</label>
                <textarea
                  rows={2}
                  value={trxForm.description}
                  onChange={(e) => setTrxForm({ ...trxForm, description: e.target.value })}
                  className="w-full p-2.5 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Bukti Transaksi (Foto Kwitansi / PDF)
                </label>
                <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-600 cursor-pointer hover:bg-slate-100">
                  <Upload className="w-4 h-4 text-teal-700" />
                  <span>{trxFile ? trxFile.name : 'Pilih foto atau dokumen bukti...'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(e) => setTrxFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
            <ModalFooter saving={saving} onCancel={() => setTrxModal(false)} />
          </form>
        </ModalShell>
      )}

      {/* New Student Bill Modal */}
      {billModal && (
        <ModalShell title="Buat Tagihan Pendidikan Siswa" onClose={() => setBillModal(false)}>
          <form onSubmit={saveBill} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Lembaga *</label>
                <select
                  disabled={!isSuperAdmin}
                  value={billForm.institutionId}
                  onChange={(e) => {
                    const inst = e.target.value as InstitutionId;
                    const first = students.find((s) => s.institutionId === inst && s.status === 'aktif');
                    setBillForm({ ...billForm, institutionId: inst, studentId: first?.id || '' });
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
                  value={billForm.studentId}
                  onChange={(e) => setBillForm({ ...billForm, studentId: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="">-- Pilih Siswa --</option>
                  {students
                    .filter((s) => s.institutionId === billForm.institutionId && s.status === 'aktif')
                    .map((s) => (
                      <option key={s.id} value={s.id}>{s.fullName} ({s.nis})</option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Jenis Tagihan *</label>
                <select
                  value={billForm.billTypeName}
                  onChange={(e) => {
                    const cat = financialCategories.find((c) => c.name === e.target.value);
                    setBillForm({
                      ...billForm,
                      billTypeName: e.target.value,
                      billAmount: cat?.defaultAmount || billForm.billAmount,
                    });
                  }}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  {financialCategories
                    .filter((c) => c.type === 'tagihan_siswa' && c.isActive)
                    .map((c) => (
                      <option key={c.id} value={c.name}>{c.name}</option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Periode Tagihan</label>
                <input
                  value={billForm.period}
                  onChange={(e) => setBillForm({ ...billForm, period: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nominal Tagihan (Rp) *</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={billForm.billAmount}
                  onChange={(e) => setBillForm({ ...billForm, billAmount: Number(e.target.value) })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Jatuh Tempo</label>
                <input
                  type="date"
                  value={billForm.dueDate}
                  onChange={(e) => setBillForm({ ...billForm, dueDate: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
            </div>
            <ModalFooter saving={saving} onCancel={() => setBillModal(false)} submitLabel="Simpan Tagihan" />
          </form>
        </ModalShell>
      )}

      {/* Pay Student Bill Modal */}
      {payModalBill && (
        <ModalShell
          title={`Catat Pembayaran · ${payModalBill.studentName}`}
          onClose={() => setPayModalBill(null)}
        >
          <form onSubmit={submitStudentPayment} className="space-y-3.5">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs space-y-1">
              <p className="font-semibold text-slate-900">
                {payModalBill.billTypeName} ({payModalBill.period || '-'})
              </p>
              <p className="text-slate-600">
                Sisa tagihan: <strong className="text-[#C8922B]">{formatRupiah(payModalBill.remainingAmount)}</strong>
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Jumlah Bayar (Rp) *</label>
                <input
                  type="number"
                  min={1}
                  max={payModalBill.remainingAmount}
                  required
                  value={payForm.amount}
                  onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Bayar *</label>
                <input
                  type="date"
                  required
                  value={payForm.paymentDate}
                  onChange={(e) => setPayForm({ ...payForm, paymentDate: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Metode Pembayaran *</label>
                <select
                  value={payForm.paymentMethod}
                  onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value as PaymentMethod })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="Tunai">Tunai</option>
                  <option value="Transfer Bank">Transfer Bank</option>
                  <option value="QRIS">QRIS</option>
                  <option value="Lainnya">Lainnya</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Petugas Penerima *</label>
                <input
                  required
                  value={payForm.officerName}
                  onChange={(e) => setPayForm({ ...payForm, officerName: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
            </div>
            <ModalFooter saving={saving} onCancel={() => setPayModalBill(null)} submitLabel="Proses Pembayaran" />
          </form>
        </ModalShell>
      )}

      <AttachmentViewerModal
        attachmentId={viewAttachmentId}
        title="Bukti Transaksi Keuangan"
        onClose={() => setViewAttachmentId(null)}
      />

      <ConfirmModal
        open={Boolean(cancelTrx)}
        title="Batalkan Transaksi Keuangan"
        message={`Transaksi ${cancelTrx?.transactionNumber} senilai ${formatRupiah(cancelTrx?.amount || 0)} akan ditandai DIBATALKAN dan tidak dihitung ke dalam saldo maupun laporan keuangan.`}
        confirmLabel="Ya, Batalkan Transaksi"
        loading={cancelling}
        onConfirm={confirmCancelTrx}
        onCancel={() => setCancelTrx(null)}
      />
    </div>
  );
}

function FinanceCard({
  label,
  value,
  sub,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: 'teal' | 'gold' | 'slate' | 'red';
}) {
  const iconStyle =
    tone === 'teal'
      ? 'bg-teal-50 text-teal-700'
      : tone === 'gold'
      ? 'bg-amber-50 text-[#C8922B]'
      : tone === 'red'
      ? 'bg-red-50 text-red-600'
      : 'bg-slate-100 text-slate-600';

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4.5 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500 truncate">{label}</p>
        <p className="text-lg sm:text-xl font-bold text-slate-900 mt-1.5 font-mono-tabular truncate">
          {value}
        </p>
        <p className="text-[11px] text-slate-400 mt-1 truncate">{sub}</p>
      </div>
      <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${iconStyle}`}>
        <Icon className="w-4 h-4" />
      </div>
    </div>
  );
}
