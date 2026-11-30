import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Shield,
  UserPlus,
  Building2,
  Tags,
  History,
  Pencil,
  Trash2,
  Check,
  Sparkles,
  Megaphone,
  RefreshCw,
} from 'lucide-react';
import { useData } from '../contexts/DataContext';
import { useAuth } from '../contexts/AuthContext';
import {
  FinancialCategory,
  INSTITUTION_LIST,
  INSTITUTION_NAME_MAP,
  Institution,
  InstitutionId,
  InstitutionScope,
  NavSection,
  ParentAnnouncement,
  PortalVerificationMode,
  ROLE_LABELS,
  RoleType,
} from '../types';
import {
  FIREBASE_PROJECT_ID,
  STAFF_EMAIL_DOMAIN,
  formatFirestoreErrorMessage,
  isValidStaffUsername,
  provisionSecondaryEmailUser,
  resolveStaffAuthEmail,
} from '../firebase';
import {
  createDocument,
  deleteDocument,
  generateDocId,
  inviteOrUpdateUserRole,
  loadDemoDataset,
  recordActivityLog,
  syncAllInstitutionPortals,
  updateDocument,
} from '../services/firestoreService';
import { formatRupiah, formatTimestampId } from '../utils/exportUtils';
import { ConfirmModal } from '../components/ConfirmModal';
import { DataTablePagination } from '../components/DataTablePagination';
import { ModalFooter, ModalShell } from './MasterDataPage';

export type SettingsTab =
  | 'pengguna'
  | 'akses'
  | 'lembaga'
  | 'keuangan'
  | 'log';

export function SettingsPage({
  tab,
  onNavigate,
}: {
  tab: SettingsTab;
  onNavigate: (section: NavSection) => void;
}) {
  const { userProfile } = useAuth();
  const {
    users,
    userInvites,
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
    financialCategories,
    activityLogs,
    isSuperAdmin,
    canWriteTeaching,
    selectedInstitution,
    showToast,
  } = useData();

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 12;

  // User Invite/Create Modal
  const [userModal, setUserModal] = useState(false);
  const [userForm, setUserForm] = useState({
    loginMode: 'username' as 'username' | 'email',
    username: '',
    email: '',
    displayName: '',
    role: 'guru' as RoleType,
    institutionId: 'sdit' as InstitutionScope,
    isActive: true,
    createEmailPassword: true,
    password: '',
    existingUid: '',
  });

  // Institution Edit Modal
  const [instModal, setInstModal] = useState<Institution | null>(null);
  const [instForm, setInstForm] = useState({
    name: '',
    headName: '',
    phone: '',
    address: '',
    openingBalance: 0,
    task: 30,
    practice: 30,
    exam: 40,
    portalVerificationMode: 'nis' as PortalVerificationMode,
  });

  // Parent Announcement Modal
  const [annModal, setAnnModal] = useState(false);
  const [annForm, setAnnForm] = useState({
    institutionId: (selectedInstitution === 'all' ? 'sdit' : selectedInstitution) as InstitutionId,
    targetScope: 'institution' as ParentAnnouncement['targetScope'],
    targetClassId: '',
    targetStudentId: '',
    title: '',
    message: '',
  });
  const [syncingPortals, setSyncingPortals] = useState(false);

  // Financial Category Modal
  const [catModal, setCatModal] = useState(false);
  const [editingCat, setEditingCat] = useState<FinancialCategory | null>(null);
  const [catForm, setCatForm] = useState({
    institutionId: (selectedInstitution === 'all' ? 'all' : selectedInstitution) as InstitutionScope,
    type: 'pemasukan' as FinancialCategory['type'],
    name: '',
    description: '',
    defaultAmount: 0,
    isActive: true,
  });

  const [saving, setSaving] = useState(false);
  const [deleteCat, setDeleteCat] = useState<FinancialCategory | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);

  const saveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;

    const displayNameTrim = userForm.displayName.trim();
    if (!displayNameTrim) {
      showToast('error', 'Nama Lengkap Wajib Diisi');
      return;
    }

    let authEmail = '';
    let usernameVal: string | undefined;

    if (userForm.loginMode === 'username') {
      const uname = userForm.username.trim().toLowerCase();
      if (!isValidStaffUsername(uname)) {
        showToast(
          'error',
          'Username Tidak Valid',
          'Gunakan minimal 3 karakter: huruf kecil, angka, titik (.), garis bawah (_), atau strip (-).'
        );
        return;
      }
      usernameVal = uname;
      authEmail = resolveStaffAuthEmail(uname).authEmail;
    } else {
      const emailNorm = userForm.email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
        showToast('error', 'Format Email Tidak Valid', 'Masukkan alamat email yang benar.');
        return;
      }
      authEmail = emailNorm;
      if (userForm.username.trim()) {
        const uname = userForm.username.trim().toLowerCase();
        if (!isValidStaffUsername(uname)) {
          showToast(
            'error',
            'Username Tidak Valid',
            'Username opsional minimal 3 karakter (huruf kecil, angka, ., _, -).'
          );
          return;
        }
        usernameVal = uname;
      }
    }

    const shouldProvisionPassword =
      !userForm.existingUid &&
      (userForm.loginMode === 'username' || userForm.createEmailPassword);

    if (shouldProvisionPassword && userForm.password.length < 6) {
      showToast('error', 'Kata Sandi Terlalu Pendek', 'Kata sandi minimal 6 karakter.');
      return;
    }

    setSaving(true);
    try {
      let provisionedUid: string | undefined;
      let authWarning = '';

      if (shouldProvisionPassword) {
        try {
          const prov = await provisionSecondaryEmailUser(authEmail, userForm.password, {
            sendVerification: false,
          });
          provisionedUid = prov.uid;
        } catch (err: unknown) {
          const code = (err as { code?: string })?.code || '';
          if (code === 'auth/email-already-in-use') {
            showToast(
              'error',
              'Akun Sudah Terdaftar',
              `${usernameVal ? `Username @${usernameVal}` : authEmail} sudah terdaftar di Firebase Auth. Gunakan username atau email lain.`
            );
            setSaving(false);
            return;
          }
          if (code === 'auth/operation-not-allowed') {
            authWarning = ` Penyedia Email/Password di Firebase Console (${FIREBASE_PROJECT_ID}) belum diaktifkan sehingga akun sandi belum bisa login sebelum diaktifkan.`;
          } else {
            authWarning = ` Catatan Auth (${code || 'gagal buat sandi'}).`;
          }
        }
      }

      await inviteOrUpdateUserRole({
        email: authEmail,
        username: usernameVal,
        displayName: displayNameTrim,
        role: userForm.role,
        institutionId: userForm.role === 'super_admin' ? 'all' : userForm.institutionId,
        isActive: userForm.isActive,
        createdBy: userProfile.uid,
        existingUserUid: userForm.existingUid || undefined,
        provisionedUid,
      });

      await recordActivityLog({
        institutionId: 'all',
        userId: userProfile.uid,
        userName: userProfile.displayName,
        userRole: userProfile.role,
        action: userForm.existingUid ? 'UPDATE' : 'CREATE',
        module: 'Manajemen Pengguna',
        description: `Mengatur akun ${usernameVal ? `@${usernameVal} (${authEmail})` : authEmail} sebagai ${ROLE_LABELS[userForm.role]} (${INSTITUTION_NAME_MAP[userForm.role === 'super_admin' ? 'all' : userForm.institutionId]})`,
      });

      const labelDisplay = usernameVal ? `@${usernameVal}` : authEmail;
      if (authWarning) {
        showToast('info', 'Hak Akses Tersimpan dengan Catatan', `${labelDisplay}.${authWarning}`);
      } else if (provisionedUid) {
        showToast(
          'success',
          'Akun Pengguna Siap Digunakan',
          `${labelDisplay} dapat langsung login tanpa menunggu verifikasi email.`
        );
      } else {
        showToast('success', 'Hak Akses Pengguna Disimpan', labelDisplay);
      }
      setUserModal(false);
    } catch (err) {
      showToast('error', 'Gagal Menyimpan Pengguna', formatFirestoreErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const saveInstitution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!instModal || !userProfile) return;
    const sumWeights = Number(instForm.task) + Number(instForm.practice) + Number(instForm.exam);
    if (sumWeights !== 100) {
      showToast('error', 'Total Bobot Harus 100%', `Saat ini jumlah bobot = ${sumWeights}%.`);
      return;
    }
    setSaving(true);
    try {
      const updatedInst: Institution = {
        ...instModal,
        name: instForm.name.trim(),
        headName: instForm.headName.trim(),
        phone: instForm.phone.trim(),
        address: instForm.address.trim(),
        openingBalance: Number(instForm.openingBalance) || 0,
        gradeWeights: {
          task: Number(instForm.task),
          practice: Number(instForm.practice),
          exam: Number(instForm.exam),
        },
        portalVerificationMode: instForm.portalVerificationMode,
      };
      await updateDocument('institutions', instModal.id, {
        name: updatedInst.name,
        headName: updatedInst.headName,
        phone: updatedInst.phone,
        address: updatedInst.address,
        openingBalance: updatedInst.openingBalance,
        gradeWeights: updatedInst.gradeWeights,
        portalVerificationMode: updatedInst.portalVerificationMode,
      });
      await syncAllInstitutionPortals({
        institutionId: instModal.id,
        institutions: institutions.map((i) => (i.id === instModal.id ? updatedInst : i)),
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
        actorUid: userProfile.uid,
      });
      await recordActivityLog({
        institutionId: instModal.id,
        userId: userProfile.uid,
        userName: userProfile.displayName,
        userRole: userProfile.role,
        action: 'SETTINGS',
        module: 'Pengaturan Lembaga',
        targetId: instModal.id,
        description: `Memperbarui profil, bobot nilai, dan mode Portal Orang Tua (${instForm.portalVerificationMode}) untuk ${instForm.name}`,
      });
      showToast('success', 'Pengaturan Lembaga Disimpan', instForm.name);
      setInstModal(null);
    } catch (err) {
      showToast('error', 'Gagal Menyimpan Pengaturan Lembaga', formatFirestoreErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleManualSyncPortals = async () => {
    if (!userProfile) return;
    setSyncingPortals(true);
    try {
      const targetInst = selectedInstitution === 'all' ? undefined : selectedInstitution;
      const count = await syncAllInstitutionPortals({
        institutionId: targetInst,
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
        actorUid: userProfile.uid,
      });
      showToast('success', 'Sinkronisasi Portal Selesai', `${count} profil siswa di Portal Orang Tua diperbarui.`);
    } catch {
      showToast('error', 'Gagal Sinkronisasi Portal');
    } finally {
      setSyncingPortals(false);
    }
  };

  const saveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    setSaving(true);
    try {
      const id = generateDocId('ann');
      const payload = {
        institutionId: annForm.institutionId,
        targetScope: annForm.targetScope,
        targetClassId: annForm.targetScope === 'class' ? annForm.targetClassId : undefined,
        targetStudentId: annForm.targetScope === 'student' ? annForm.targetStudentId : undefined,
        title: annForm.title.trim(),
        message: annForm.message.trim(),
        createdBy: userProfile.uid,
        createdByName: userProfile.displayName,
      };
      await createDocument('parent_announcements', id, payload);
      const nextAnnouncements: ParentAnnouncement[] = [
        ...parentAnnouncements,
        { id, ...payload, createdAt: new Date().toISOString() },
      ];
      await syncAllInstitutionPortals({
        institutionId: annForm.institutionId,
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
        parentAnnouncements: nextAnnouncements,
        actorUid: userProfile.uid,
      });
      showToast('success', 'Pengumuman Portal Diterbitkan', payload.title);
      setAnnModal(false);
    } catch (err) {
      showToast('error', 'Gagal Menerbitkan Pengumuman', formatFirestoreErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAnnouncement = async (ann: ParentAnnouncement) => {
    if (!userProfile) return;
    try {
      await deleteDocument('parent_announcements', ann.id);
      const remaining = parentAnnouncements.filter((a) => a.id !== ann.id);
      await syncAllInstitutionPortals({
        institutionId: ann.institutionId,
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
        parentAnnouncements: remaining,
        actorUid: userProfile.uid,
      });
      showToast('success', 'Pengumuman Dihapus');
    } catch {
      showToast('error', 'Gagal Menghapus Pengumuman');
    }
  };

  const saveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    setSaving(true);
    try {
      const payload = {
        institutionId: catForm.institutionId,
        type: catForm.type,
        name: catForm.name.trim(),
        description: catForm.description.trim(),
        defaultAmount: Number(catForm.defaultAmount) || 0,
        isActive: catForm.isActive,
      };
      if (editingCat) {
        const { institutionId: _i, ...updatable } = payload;
        await updateDocument('financial_categories', editingCat.id, updatable);
        showToast('success', 'Kategori Keuangan Diperbarui');
      } else {
        const id = generateDocId('cat');
        await createDocument('financial_categories', id, payload);
        showToast('success', 'Kategori Keuangan Ditambahkan');
      }
      setCatModal(false);
    } catch (err) {
      showToast('error', 'Gagal Menyimpan Kategori', formatFirestoreErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteCategory = async () => {
    if (!deleteCat) return;
    setDeleting(true);
    try {
      await deleteDocument('financial_categories', deleteCat.id);
      showToast('success', 'Kategori Dihapus');
      setDeleteCat(null);
    } catch (err) {
      showToast('error', 'Gagal Menghapus Kategori', formatFirestoreErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activityLogs.filter(
      (l) =>
        !q ||
        l.userName.toLowerCase().includes(q) ||
        l.module.toLowerCase().includes(q) ||
        l.description.toLowerCase().includes(q)
    );
  }, [activityLogs, search]);

  const paginatedLogs = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredLogs.slice(start, start + pageSize);
  }, [filteredLogs, page]);

  // Combined user + invite view
  const combinedUsers = useMemo(() => {
    const map = new Map<
      string,
      {
        email: string;
        username?: string;
        displayName: string;
        role: RoleType;
        institutionId: InstitutionScope;
        isActive: boolean;
        status: 'Siap Login' | 'Menunggu Login';
        uid?: string;
      }
    >();
    for (const inv of userInvites) {
      const e = inv.email.toLowerCase();
      map.set(e, {
        email: e,
        username: inv.username,
        displayName: inv.displayName,
        role: inv.role,
        institutionId: inv.institutionId,
        isActive: inv.isActive,
        status: 'Menunggu Login',
      });
    }
    for (const u of users) {
      const e = u.email.toLowerCase();
      map.set(e, {
        email: e,
        username: u.username || map.get(e)?.username,
        displayName: u.displayName,
        role: u.role,
        institutionId: u.institutionId,
        isActive: u.isActive,
        status: 'Siap Login',
        uid: u.uid,
      });
    }
    return Array.from(map.values()).sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [users, userInvites]);

  const handleSeedDemo = async () => {
    if (!userProfile) return;
    setSeedingDemo(true);
    try {
      await loadDemoDataset(userProfile.uid, userProfile.displayName);
      showToast('success', 'Data Contoh Mode Demo Dimuat');
    } catch (err) {
      showToast('error', 'Gagal Memuat Data Contoh', formatFirestoreErrorMessage(err));
    } finally {
      setSeedingDemo(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Tab Pengaturan Pengguna */}
      {tab === 'pengguna' && (
        <>
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 font-display">
                Manajemen Pengguna &amp; Akun
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Buat akun guru/staf langsung menggunakan username + sandi atau email apa saja tanpa menunggu verifikasi.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setUserForm({
                  loginMode: 'username',
                  username: '',
                  email: '',
                  displayName: '',
                  role: 'guru',
                  institutionId: 'sdit',
                  isActive: true,
                  createEmailPassword: true,
                  password: '',
                  existingUid: '',
                });
                setUserModal(true);
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              Tambah Pengguna
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Nama Pengguna</th>
                    <th className="py-3 px-4">Username / Email Login</th>
                    <th className="py-3 px-4">Hak Akses</th>
                    <th className="py-3 px-4">Lembaga</th>
                    <th className="py-3 px-4">Status Akun</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {combinedUsers.map((u) => {
                    const isStaffAlias = u.email.endsWith(`@${STAFF_EMAIL_DOMAIN}`);
                    const derivedUsername =
                      u.username || (isStaffAlias ? u.email.split('@')[0] : '');
                    return (
                      <tr key={u.email} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-semibold text-slate-900">{u.displayName}</td>
                        <td className="py-3 px-4 font-mono-tabular text-xs text-slate-700">
                          {derivedUsername ? (
                            <div>
                              <span className="font-semibold text-teal-800">@{derivedUsername}</span>
                              {!isStaffAlias && (
                                <span className="block text-[11px] text-slate-500">{u.email}</span>
                              )}
                            </div>
                          ) : (
                            <span>{u.email}</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold text-teal-800">
                          {ROLE_LABELS[u.role]}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          {INSTITUTION_NAME_MAP[u.institutionId]}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <span className={u.isActive ? 'text-teal-700 font-semibold' : 'text-red-600 font-semibold'}>
                            {u.isActive ? 'Aktif' : 'Nonaktif'}
                          </span>
                          <span className="block text-[11px] text-slate-400">{u.status}</span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setUserForm({
                                loginMode: isStaffAlias ? 'username' : 'email',
                                username: derivedUsername,
                                email: u.email,
                                displayName: u.displayName,
                                role: u.role,
                                institutionId: u.institutionId,
                                isActive: u.isActive,
                                createEmailPassword: !u.uid,
                                password: '',
                                existingUid: u.uid || '',
                              });
                              setUserModal(true);
                            }}
                            className="p-1.5 rounded-md text-slate-500 hover:text-teal-700 hover:bg-teal-50 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {isSuperAdmin && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">Mode Demo (Opsional)</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Muat data contoh terpisah bertanda [DEMO] ke 3 lembaga untuk kebutuhan simulasi atau presentasi.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSeedDemo}
                disabled={seedingDemo}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-teal-700 bg-white text-teal-800 text-xs font-semibold hover:bg-teal-50 cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {seedingDemo ? 'Memuat...' : 'Muat Data Contoh (Demo)'}
              </button>
            </div>
          )}
        </>
      )}

      {/* Tab Matriks Hak Akses */}
      {tab === 'akses' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
            <Shield className="w-4 h-4 text-teal-700" />
            <div>
              <h2 className="text-base font-bold text-slate-900 font-display">
                Matriks Hak Akses &amp; Aturan Keamanan Database
              </h2>
              <p className="text-xs text-slate-500">
                Pembatasan akses diterapkan langsung pada aturan database Cloud Firestore (bukan sekadar tampilan menu).
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Modul / Kewenangan</th>
                  <th className="py-3 px-4 text-center">Super Admin</th>
                  <th className="py-3 px-4 text-center">Admin Lembaga</th>
                  <th className="py-3 px-4 text-center">Kepala Lembaga</th>
                  <th className="py-3 px-4 text-center">Guru</th>
                  <th className="py-3 px-4 text-center">Bendahara</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[
                  ['Akses Lintas 3 Lembaga', true, false, false, false, false],
                  ['Kelola Data Siswa, Guru, Kelas', true, true, false, false, false],
                  ['Lihat Laporan Lembaga', true, true, true, false, false],
                  ['Input Nilai & Tahfidz & Prestasi', true, true, false, true, false],
                  ['Lihat Data & Laporan Keuangan', true, true, true, false, true],
                  ['Kelola Pemasukan, Pengeluaran, Pembayaran', true, false, false, false, true],
                  ['Kelola Akun & Hak Akses Pengguna', true, false, false, false, false],
                ].map(([label, sa, al, kl, gr, bd], idx) => (
                  <tr key={idx}>
                    <td className="py-3 px-4 font-medium text-slate-800">{label as string}</td>
                    {[sa, al, kl, gr, bd].map((allowed, cIdx) => (
                      <td key={cIdx} className="py-3 px-4 text-center">
                        {allowed ? (
                          <Check className="w-4 h-4 text-teal-700 mx-auto" />
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab Pengaturan Lembaga */}
      {tab === 'lembaga' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 font-display">
                Pengaturan Lembaga, Portal Orang Tua &amp; Bobot Penilaian
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Sesuaikan komposisi bobot nilai, saldo awal, dan mode verifikasi akses Portal Orang Tua per lembaga.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleManualSyncPortals}
                disabled={syncingPortals}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-teal-700 bg-teal-50 text-teal-800 text-xs font-semibold hover:bg-teal-100 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingPortals ? 'animate-spin' : ''}`} />
                {syncingPortals ? 'Menyinkronkan...' : 'Sinkronkan Portal Orang Tua'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('tahfidz-target')}
                className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
              >
                Atur Target Tahfidz &rarr;
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {institutions.map((inst) => (
              <div key={inst.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs font-semibold text-teal-700">{inst.code}</p>
                    <h3 className="text-base font-bold text-slate-900">{inst.name}</h3>
                    <p className="text-xs text-slate-500">{inst.level}</p>
                  </div>
                  <Building2 className="w-5 h-5 text-[#C8922B]" />
                </div>
                <div className="pt-2 border-t border-slate-100 text-xs space-y-1.5 text-slate-600">
                  <p>Kepala Lembaga: <strong className="text-slate-900">{inst.headName || '-'}</strong></p>
                  <p>Saldo Awal Kas: <strong className="font-mono-tabular text-slate-900">{formatRupiah(inst.openingBalance)}</strong></p>
                  <p>
                    Bobot Nilai: Tugas <strong>{inst.gradeWeights?.task ?? 30}%</strong> · Praktik{' '}
                    <strong>{inst.gradeWeights?.practice ?? 30}%</strong> · Ujian{' '}
                    <strong>{inst.gradeWeights?.exam ?? 40}%</strong>
                  </p>
                  <p>
                    Akses Portal Orang Tua:{' '}
                    <strong className="text-teal-800">
                      {(inst.portalVerificationMode || 'nis') === 'nis'
                        ? 'Verifikasi NIS Anak'
                        : 'Terbuka Tanpa NIS'}
                    </strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setInstModal(inst);
                    setInstForm({
                      name: inst.name,
                      headName: inst.headName || '',
                      phone: inst.phone || '',
                      address: inst.address || '',
                      openingBalance: inst.openingBalance || 0,
                      task: inst.gradeWeights?.task ?? 30,
                      practice: inst.gradeWeights?.practice ?? 30,
                      exam: inst.gradeWeights?.exam ?? 40,
                      portalVerificationMode: inst.portalVerificationMode || 'nis',
                    });
                  }}
                  className="w-full h-9 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Ubah Pengaturan Lembaga
                </button>
              </div>
            ))}
          </div>

          {/* Parent Announcements Management */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Megaphone className="w-4 h-4 text-[#C8922B]" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Pengumuman Resmi Portal Orang Tua
                  </h3>
                  <p className="text-xs text-slate-500">
                    Terbitkan informasi penting untuk wali murid per lembaga, per kelas, atau siswa tertentu.
                  </p>
                </div>
              </div>
              {canWriteTeaching && (
                <button
                  type="button"
                  onClick={() => {
                    const defInst: InstitutionId =
                      selectedInstitution === 'all' ? 'sdit' : selectedInstitution;
                    setAnnForm({
                      institutionId: defInst,
                      targetScope: 'institution',
                      targetClassId: '',
                      targetStudentId: '',
                      title: '',
                      message: '',
                    });
                    setAnnModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Buat Pengumuman
                </button>
              )}
            </div>
            <div className="divide-y divide-slate-100">
              {parentAnnouncements.length === 0 ? (
                <p className="p-6 text-center text-sm text-slate-500">
                  Belum ada pengumuman untuk Portal Orang Tua.
                </p>
              ) : (
                parentAnnouncements.map((ann) => (
                  <div key={ann.id} className="px-5 py-3.5 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs text-teal-800 font-semibold">
                        {ann.institutionId.toUpperCase()} · Target:{' '}
                        {ann.targetScope === 'institution'
                          ? 'Seluruh Siswa Lembaga'
                          : ann.targetScope === 'class'
                          ? classes.find((c) => c.id === ann.targetClassId)?.name || 'Kelas Tertentu'
                          : students.find((s) => s.id === ann.targetStudentId)?.fullName || 'Siswa Tertentu'}
                      </p>
                      <p className="text-sm font-bold text-slate-900 mt-0.5">{ann.title}</p>
                      <p className="text-xs text-slate-600 mt-0.5">{ann.message}</p>
                    </div>
                    {canWriteTeaching && (
                      <button
                        type="button"
                        onClick={() => handleDeleteAnnouncement(ann)}
                        className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                        title="Hapus Pengumuman"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab Pengaturan Kategori Keuangan */}
      {tab === 'keuangan' && (
        <>
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 font-display">
                Pengaturan Kategori Keuangan &amp; Jenis Tagihan
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tambah atau ubah kategori pemasukan, pengeluaran, serta jenis tagihan siswa.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingCat(null);
                setCatForm({
                  institutionId: isSuperAdmin ? 'all' : (selectedInstitution as InstitutionScope),
                  type: 'pemasukan',
                  name: '',
                  description: '',
                  defaultAmount: 0,
                  isActive: true,
                });
                setCatModal(true);
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Tambah Kategori
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Nama Kategori</th>
                    <th className="py-3 px-4">Jenis</th>
                    <th className="py-3 px-4">Lembaga</th>
                    <th className="py-3 px-4 text-right">Nominal Default</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {financialCategories.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-medium text-slate-900 flex items-center gap-2">
                        <Tags className="w-3.5 h-3.5 text-teal-700" />
                        {c.name}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 capitalize">
                        {c.type.replace('_', ' ')}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {c.institutionId === 'all' ? 'Semua Lembaga' : c.institutionId.toUpperCase()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-xs">
                        {c.defaultAmount ? formatRupiah(c.defaultAmount) : '-'}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        <span className={c.isActive ? 'text-teal-700' : 'text-slate-400'}>
                          {c.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCat(c);
                            setCatForm({
                              institutionId: c.institutionId,
                              type: c.type,
                              name: c.name,
                              description: c.description || '',
                              defaultAmount: c.defaultAmount || 0,
                              isActive: c.isActive,
                            });
                            setCatModal(true);
                          }}
                          className="p-1.5 rounded-md text-slate-500 hover:text-teal-700 hover:bg-teal-50 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteCat(c)}
                          className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer ml-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Tab Log Aktivitas */}
      {tab === 'log' && (
        <>
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <History className="w-5 h-5 text-teal-700" />
              <div>
                <h2 className="text-lg font-bold text-slate-900 font-display">
                  Log Aktivitas Pengguna
                </h2>
                <p className="text-xs text-slate-500">
                  Jejak audit otomatis setiap penambahan, perubahan, penghapusan, dan ekspor data.
                </p>
              </div>
            </div>
            <div className="relative min-w-[240px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari pengguna atau aktivitas..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 text-xs sm:text-sm"
              />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Waktu</th>
                    <th className="py-3 px-4">Pengguna</th>
                    <th className="py-3 px-4">Aksi &amp; Modul</th>
                    <th className="py-3 px-4">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedLogs.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-sm text-slate-500">
                        Belum ada aktivitas tercatat.
                      </td>
                    </tr>
                  ) : (
                    paginatedLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono-tabular text-xs text-slate-500 whitespace-nowrap">
                          {formatTimestampId(log.createdAt)}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <span className="font-semibold text-slate-900">{log.userName}</span>
                          <span className="block text-slate-400">{log.userRole}</span>
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <span className="font-semibold text-teal-800">{log.action}</span>
                          <span className="mx-1 text-slate-300">·</span>
                          <span className="text-slate-700">{log.module}</span>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">{log.description}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <DataTablePagination
              totalItems={filteredLogs.length}
              pageSize={pageSize}
              currentPage={page}
              onPageChange={setPage}
            />
          </div>
        </>
      )}

      {/* User Modal */}
      {userModal && (
        <ModalShell title="Kelola Akun & Hak Akses Pengguna" onClose={() => setUserModal(false)}>
          <form onSubmit={saveUser} className="space-y-3.5">
            {!userForm.existingUid && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Metode Login Pengguna *</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setUserForm({ ...userForm, loginMode: 'username', createEmailPassword: true })}
                    className={`h-9 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                      userForm.loginMode === 'username'
                        ? 'bg-teal-50 border-teal-600 text-teal-800'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Username + Sandi (Langsung)
                  </button>
                  <button
                    type="button"
                    onClick={() => setUserForm({ ...userForm, loginMode: 'email' })}
                    className={`h-9 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                      userForm.loginMode === 'email'
                        ? 'bg-teal-50 border-teal-600 text-teal-800'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Email Apa Saja
                  </button>
                </div>
              </div>
            )}

            {userForm.loginMode === 'username' ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Username Login *</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={60}
                  disabled={Boolean(userForm.existingUid)}
                  placeholder="cth. guru.fauzi"
                  value={userForm.username}
                  onChange={(e) =>
                    setUserForm({ ...userForm, username: e.target.value.toLowerCase().replace(/\s+/g, '') })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm disabled:bg-slate-100"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Huruf kecil, angka, titik (.), garis bawah (_), atau strip (-). Guru langsung login tanpa verifikasi email.
                </p>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email Pengguna *</label>
                  <input
                    type="email"
                    required
                    disabled={Boolean(userForm.existingUid)}
                    placeholder="nama@email-apa-saja.com"
                    value={userForm.email}
                    onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Username Alias (Opsional)</label>
                  <input
                    type="text"
                    minLength={3}
                    maxLength={60}
                    placeholder="cth. guru.fauzi (opsional)"
                    value={userForm.username}
                    onChange={(e) =>
                      setUserForm({ ...userForm, username: e.target.value.toLowerCase().replace(/\s+/g, '') })
                    }
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap *</label>
              <input
                required
                maxLength={120}
                value={userForm.displayName}
                onChange={(e) => setUserForm({ ...userForm, displayName: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Peran / Role *</label>
                <select
                  value={userForm.role}
                  onChange={(e) => {
                    const role = e.target.value as RoleType;
                    setUserForm({
                      ...userForm,
                      role,
                      institutionId:
                        role === 'super_admin'
                          ? 'all'
                          : userForm.institutionId === 'all'
                          ? 'sdit'
                          : userForm.institutionId,
                    });
                  }}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  {(Object.keys(ROLE_LABELS) as RoleType[]).map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Cakupan Lembaga *</label>
                <select
                  disabled={userForm.role === 'super_admin'}
                  value={userForm.role === 'super_admin' ? 'all' : userForm.institutionId}
                  onChange={(e) => setUserForm({ ...userForm, institutionId: e.target.value as InstitutionScope })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm disabled:bg-slate-100"
                >
                  {userForm.role === 'super_admin' && <option value="all">Semua Lembaga</option>}
                  {INSTITUTION_LIST.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {!userForm.existingUid && (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                {userForm.loginMode === 'username' ? (
                  <p className="text-xs font-semibold text-teal-800">
                    Kata Sandi Awal (Guru langsung login tanpa verifikasi email) *
                  </p>
                ) : (
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={userForm.createEmailPassword}
                      onChange={(e) => setUserForm({ ...userForm, createEmailPassword: e.target.checked })}
                    />
                    Buat kata sandi langsung (tanpa tunggu verifikasi email)
                  </label>
                )}

                {(userForm.loginMode === 'username' || userForm.createEmailPassword) && (
                  <input
                    type="password"
                    minLength={6}
                    required
                    placeholder="Kata sandi minimal 6 karakter"
                    value={userForm.password}
                    onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm bg-white"
                  />
                )}
                {userForm.loginMode === 'email' && !userForm.createEmailPassword && (
                  <p className="text-[11px] text-slate-500">
                    Tanpa sandi, pengguna masuk menggunakan tombol &ldquo;Masuk dengan Google&rdquo; memakai email tersebut.
                  </p>
                )}
              </div>
            )}

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={userForm.isActive}
                onChange={(e) => setUserForm({ ...userForm, isActive: e.target.checked })}
              />
              Status Akun Aktif
            </label>
            <ModalFooter saving={saving} onCancel={() => setUserModal(false)} />
          </form>
        </ModalShell>
      )}

      {/* Institution Edit Modal */}
      {instModal && (
        <ModalShell title={`Pengaturan · ${instModal.name}`} onClose={() => setInstModal(null)}>
          <form onSubmit={saveInstitution} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lembaga *</label>
              <input
                required
                value={instForm.name}
                onChange={(e) => setInstForm({ ...instForm, name: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kepala Lembaga</label>
                <input
                  value={instForm.headName}
                  onChange={(e) => setInstForm({ ...instForm, headName: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Telepon</label>
                <input
                  value={instForm.phone}
                  onChange={(e) => setInstForm({ ...instForm, phone: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Saldo Awal Kas (Rp)</label>
              <input
                type="number"
                min={0}
                value={instForm.openingBalance}
                onChange={(e) => setInstForm({ ...instForm, openingBalance: Number(e.target.value) })}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm font-mono-tabular"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Bobot Tugas (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={instForm.task}
                  onChange={(e) => setInstForm({ ...instForm, task: Number(e.target.value) })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Bobot Praktik (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={instForm.practice}
                  onChange={(e) => setInstForm({ ...instForm, practice: Number(e.target.value) })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Bobot Ujian (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={instForm.exam}
                  onChange={(e) => setInstForm({ ...instForm, exam: Number(e.target.value) })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Keamanan Akses Portal Orang Tua (Tanpa Login)
              </label>
              <select
                value={instForm.portalVerificationMode}
                onChange={(e) =>
                  setInstForm({
                    ...instForm,
                    portalVerificationMode: e.target.value as PortalVerificationMode,
                  })
                }
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
              >
                <option value="nis">Verifikasi Nomor Induk Siswa (NIS) — Disarankan</option>
                <option value="open">Langsung Buka dari Pencarian Nama (Tanpa NIS)</option>
              </select>
            </div>
            <ModalFooter saving={saving} onCancel={() => setInstModal(null)} />
          </form>
        </ModalShell>
      )}

      {/* Parent Announcement Modal */}
      {annModal && (
        <ModalShell title="Buat Pengumuman Portal Orang Tua" onClose={() => setAnnModal(false)}>
          <form onSubmit={saveAnnouncement} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Lembaga *</label>
                <select
                  disabled={!isSuperAdmin}
                  value={annForm.institutionId}
                  onChange={(e) =>
                    setAnnForm({
                      ...annForm,
                      institutionId: e.target.value as InstitutionId,
                      targetClassId: '',
                      targetStudentId: '',
                    })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm disabled:bg-slate-100"
                >
                  {INSTITUTION_LIST.map((i) => (
                    <option key={i.id} value={i.id}>{i.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Sasaran Pengumuman *</label>
                <select
                  value={annForm.targetScope}
                  onChange={(e) =>
                    setAnnForm({
                      ...annForm,
                      targetScope: e.target.value as ParentAnnouncement['targetScope'],
                    })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="institution">Seluruh Wali Murid Lembaga</option>
                  <option value="class">Kelas Tertentu</option>
                  <option value="student">Siswa Tertentu</option>
                </select>
              </div>
            </div>

            {annForm.targetScope === 'class' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Pilih Kelas *</label>
                <select
                  required
                  value={annForm.targetClassId}
                  onChange={(e) => setAnnForm({ ...annForm, targetClassId: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="">-- Pilih Kelas --</option>
                  {classes
                    .filter((c) => c.institutionId === annForm.institutionId)
                    .map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                </select>
              </div>
            )}

            {annForm.targetScope === 'student' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Pilih Siswa *</label>
                <select
                  required
                  value={annForm.targetStudentId}
                  onChange={(e) => setAnnForm({ ...annForm, targetStudentId: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="">-- Pilih Siswa --</option>
                  {students
                    .filter((s) => s.institutionId === annForm.institutionId)
                    .map((s) => (
                      <option key={s.id} value={s.id}>{s.fullName} ({s.className})</option>
                    ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Judul Pengumuman *</label>
              <input
                required
                value={annForm.title}
                onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
                placeholder="cth. Jadwal Pembagian Rapor Semester Ganjil"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Isi Pengumuman *</label>
              <textarea
                required
                rows={3}
                value={annForm.message}
                onChange={(e) => setAnnForm({ ...annForm, message: e.target.value })}
                placeholder="Tuliskan informasi penting untuk orang tua / wali murid..."
                className="w-full p-2.5 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            <ModalFooter saving={saving} onCancel={() => setAnnModal(false)} submitLabel="Terbitkan Pengumuman" />
          </form>
        </ModalShell>
      )}

      {/* Financial Category Modal */}
      {catModal && (
        <ModalShell
          title={editingCat ? 'Edit Kategori Keuangan' : 'Tambah Kategori Keuangan'}
          onClose={() => setCatModal(false)}
        >
          <form onSubmit={saveCategory} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Jenis *</label>
                <select
                  value={catForm.type}
                  onChange={(e) => setCatForm({ ...catForm, type: e.target.value as FinancialCategory['type'] })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                >
                  <option value="pemasukan">Pemasukan</option>
                  <option value="pengeluaran">Pengeluaran</option>
                  <option value="tagihan_siswa">Tagihan Siswa</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Lembaga *</label>
                <select
                  disabled={Boolean(editingCat) || !isSuperAdmin}
                  value={catForm.institutionId}
                  onChange={(e) => setCatForm({ ...catForm, institutionId: e.target.value as InstitutionScope })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm disabled:bg-slate-100"
                >
                  {isSuperAdmin && <option value="all">Semua Lembaga</option>}
                  {INSTITUTION_LIST.map((i) => (
                    <option key={i.id} value={i.id}>{i.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Kategori / Jenis Tagihan *</label>
              <input
                required
                value={catForm.name}
                onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
              />
            </div>
            {catForm.type === 'tagihan_siswa' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nominal Default (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={catForm.defaultAmount}
                  onChange={(e) => setCatForm({ ...catForm, defaultAmount: Number(e.target.value) })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm font-mono-tabular"
                />
              </div>
            )}
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={catForm.isActive}
                onChange={(e) => setCatForm({ ...catForm, isActive: e.target.checked })}
              />
              Kategori Aktif
            </label>
            <ModalFooter saving={saving} onCancel={() => setCatModal(false)} />
          </form>
        </ModalShell>
      )}

      <ConfirmModal
        open={Boolean(deleteCat)}
        title="Hapus Kategori Keuangan"
        message={`Hapus kategori "${deleteCat?.name}"?`}
        loading={deleting}
        onConfirm={confirmDeleteCategory}
        onCancel={() => setDeleteCat(null)}
      />
    </div>
  );
}
