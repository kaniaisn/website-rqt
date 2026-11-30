import { useState, useMemo } from 'react';
import { Bell, Building2, LogOut, Menu, User as UserIcon, ChevronDown } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import {
  INSTITUTION_LIST,
  INSTITUTION_NAME_MAP,
  InstitutionScope,
  NavSection,
  ROLE_LABELS,
} from '../types';
import { NAV_GROUPS } from './Sidebar';

interface HeaderProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onOpenMobileMenu: () => void;
}

export function Header({ activeSection, onSelectSection, onOpenMobileMenu }: HeaderProps) {
  const { userProfile, logout } = useAuth();
  const {
    selectedInstitution,
    setSelectedInstitution,
    isSuperAdmin,
    studentBills,
    students,
    tahfidzRecords,
    grades,
    academicYears,
    canReadFinance,
    canReadAcademic,
  } = useData();

  const activeAcademicYear = useMemo(
    () => academicYears.find((y) => y.isActive) || academicYears[0],
    [academicYears]
  );

  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const sectionTitle = useMemo(() => {
    for (const g of NAV_GROUPS) {
      const found = g.items.find((i) => i.id === activeSection);
      if (found) return { group: g.label, item: found.label };
    }
    return { group: 'Dashboard', item: 'Dashboard Utama' };
  }, [activeSection]);

  // Real actionable database notifications
  const notifications = useMemo(() => {
    const list: Array<{ id: string; title: string; detail: string; target: NavSection }> = [];
    const scopeCheck = (instId: string) =>
      selectedInstitution === 'all' || instId === selectedInstitution;

    if (canReadFinance) {
      const unpaidBills = studentBills.filter(
        (b) => scopeCheck(b.institutionId) && b.status !== 'lunas'
      );
      if (unpaidBills.length > 0) {
        list.push({
          id: 'notif_bills',
          title: `${unpaidBills.length} Tagihan Siswa Belum Lunas`,
          detail: 'Perlu tindak lanjut pembayaran pada modul Keuangan.',
          target: 'keuangan-tunggakan',
        });
      }
    }

    if (canReadAcademic) {
      const activeStudents = students.filter(
        (s) => scopeCheck(s.institutionId) && s.status === 'aktif'
      );
      const studentsWithDeposit = new Set(
        tahfidzRecords.filter((r) => scopeCheck(r.institutionId)).map((r) => r.studentId)
      );
      const withoutDeposit = activeStudents.filter((s) => !studentsWithDeposit.has(s.id));
      if (withoutDeposit.length > 0) {
        list.push({
          id: 'notif_tahfidz',
          title: `${withoutDeposit.length} Siswa Aktif Belum Setor Hafalan`,
          detail: 'Pantau dan jadwalkan setoran tahfidz siswa.',
          target: 'tahfidz-dashboard',
        });
      }

      const lowGrades = grades.filter(
        (g) => scopeCheck(g.institutionId) && g.finalScore < 75
      );
      if (lowGrades.length > 0) {
        list.push({
          id: 'notif_grades',
          title: `${lowGrades.length} Nilai di Bawah Batas KKM (< 75)`,
          detail: 'Siswa membutuhkan pendampingan akademik tambahan.',
          target: 'akademik-dashboard',
        });
      }
    }

    return list;
  }, [
    studentBills,
    students,
    tahfidzRecords,
    grades,
    selectedInstitution,
    canReadFinance,
    canReadAcademic,
  ]);

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 lg:px-6 h-16 flex items-center justify-between gap-4 no-print">
      {/* Left: Mobile menu + App Name & Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
          aria-label="Buka navigasi"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate font-display">
            Dashboard Terpadu Rumah Qur&apos;an Temi
          </h1>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 truncate">
            <span>{sectionTitle.group}</span>
            <span aria-hidden="true">/</span>
            <span className="text-teal-700 font-medium truncate">{sectionTitle.item}</span>
            {activeAcademicYear && (
              <>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <span className="hidden sm:inline text-slate-600 font-medium truncate">
                  TA {activeAcademicYear.name} ({activeAcademicYear.semester})
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Right: Institution Switcher + Notifications + User Profile */}
      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
        {/* Institution Selector */}
        <div className="relative flex items-center">
          <Building2 className="w-4 h-4 text-teal-700 absolute left-3 pointer-events-none hidden sm:block" />
          <select
            aria-label="Pilih Lembaga"
            value={selectedInstitution}
            disabled={!isSuperAdmin}
            onChange={(e) => setSelectedInstitution(e.target.value as InstitutionScope)}
            className="h-9 pl-3 sm:pl-9 pr-8 rounded-lg border border-slate-200 bg-slate-50 text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 disabled:opacity-80 disabled:cursor-not-allowed max-w-[170px] sm:max-w-[240px] truncate"
          >
            {isSuperAdmin && <option value="all">Semua Lembaga</option>}
            {INSTITUTION_LIST.filter(
              (i) => isSuperAdmin || userProfile?.institutionId === i.id
            ).map((inst) => (
              <option key={inst.id} value={inst.id}>
                {inst.name}
              </option>
            ))}
          </select>
        </div>

        {/* Notifications */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((v) => !v);
              setProfileOpen(false);
            }}
            className="relative h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-600 cursor-pointer"
            aria-label="Notifikasi"
          >
            <Bell className="w-4 h-4" />
            {notifications.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C8922B] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {notifications.length}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-lg p-3 z-50">
              <div className="flex items-center justify-between px-2 pb-2 border-b border-slate-100">
                <span className="text-xs font-semibold text-slate-900">
                  Pemberitahuan Sistem
                </span>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {notifications.length} aktif
                </span>
              </div>
              <div className="mt-2 space-y-1.5 max-h-72 overflow-y-auto">
                {notifications.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    Semua indikator akademik dan keuangan dalam kondisi baik.
                  </p>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        onSelectSection(n.target);
                        setNotifOpen(false);
                      }}
                      className="w-full text-left p-2.5 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                      <p className="text-[11px] text-slate-600 mt-0.5">{n.detail}</p>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Profile */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((v) => !v);
              setNotifOpen(false);
            }}
            className="flex items-center gap-2.5 h-9 pl-2 pr-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <div className="w-6 h-6 rounded-md bg-teal-700 text-white flex items-center justify-center text-xs font-semibold shrink-0">
              <UserIcon className="w-3.5 h-3.5" />
            </div>
            <div className="hidden md:block text-left min-w-0 max-w-[140px]">
              <p className="text-xs font-semibold text-slate-900 truncate">
                {userProfile?.displayName}
              </p>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-xl shadow-lg p-3 z-50">
              <div className="px-2 pb-2.5 border-b border-slate-100">
                <p className="text-sm font-semibold text-slate-900 truncate">
                  {userProfile?.displayName}
                </p>
                <p className="text-xs text-slate-500 truncate">{userProfile?.email}</p>
                <div className="mt-1.5 text-[11px] text-teal-800 font-medium">
                  {userProfile ? ROLE_LABELS[userProfile.role] : ''} ·{' '}
                  {userProfile ? INSTITUTION_NAME_MAP[userProfile.institutionId] : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  logout();
                }}
                className="w-full mt-2 flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Keluar dari Sistem
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
