import React, { useState } from 'react';
import {
  LayoutDashboard,
  Database,
  Award,
  BookOpen,
  GraduationCap,
  Wallet,
  FileBarChart2,
  Settings,
  Users,
  ChevronDown,
  ChevronRight,
  X,
} from 'lucide-react';
import { NavSection, RoleType } from '../types';
import { useAuth } from '../contexts/AuthContext';

export interface NavGroup {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: RoleType[];
  items: Array<{
    id: NavSection;
    label: string;
    roles: RoleType[];
  }>;
}

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru', 'bendahara'],
    items: [
      { id: 'dashboard-utama', label: 'Dashboard Utama', roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru', 'bendahara'] },
      { id: 'dashboard-lembaga', label: 'Ringkasan Seluruh Lembaga', roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga'] },
    ],
  },
  {
    id: 'master',
    label: 'Data Master',
    icon: Database,
    roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru', 'bendahara'],
    items: [
      { id: 'master-siswa', label: 'Data Siswa', roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru', 'bendahara'] },
      { id: 'master-guru', label: 'Data Guru', roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru'] },
      { id: 'master-kelas', label: 'Data Kelas', roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru'] },
      { id: 'master-mapel', label: 'Data Mata Pelajaran', roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru'] },
      { id: 'master-tahun', label: 'Tahun Ajaran', roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga'] },
    ],
  },
  {
    id: 'prestasi',
    label: 'Prestasi Siswa',
    icon: Award,
    roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru'],
    items: [
      { id: 'prestasi-dashboard', label: 'Dashboard Prestasi', roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru'] },
      { id: 'prestasi-data', label: 'Data Prestasi', roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru'] },
      { id: 'prestasi-riwayat', label: 'Riwayat Prestasi', roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru'] },
    ],
  },
  {
    id: 'tahfidz',
    label: "Tahfidz Al-Qur'an",
    icon: BookOpen,
    roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru'],
    items: [
      { id: 'tahfidz-dashboard', label: 'Dashboard Tahfidz', roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru'] },
      { id: 'tahfidz-tracking', label: 'Tracking Hafalan', roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru'] },
      { id: 'tahfidz-target', label: 'Target Hafalan', roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru'] },
      { id: 'tahfidz-riwayat', label: 'Riwayat Setoran', roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru'] },
    ],
  },
  {
    id: 'akademik',
    label: 'Akademik',
    icon: GraduationCap,
    roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru'],
    items: [
      { id: 'akademik-dashboard', label: 'Dashboard Akademik', roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru'] },
      { id: 'akademik-input', label: 'Input Nilai', roles: ['super_admin', 'admin_lembaga', 'guru'] },
      { id: 'akademik-rekap', label: 'Rekap Nilai', roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru'] },
      { id: 'akademik-riwayat', label: 'Riwayat Akademik', roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru'] },
    ],
  },
  {
    id: 'keuangan',
    label: 'Keuangan',
    icon: Wallet,
    roles: ['super_admin', 'kepala_lembaga', 'bendahara', 'admin_lembaga'],
    items: [
      { id: 'keuangan-dashboard', label: 'Dashboard Keuangan', roles: ['super_admin', 'kepala_lembaga', 'bendahara', 'admin_lembaga'] },
      { id: 'keuangan-pemasukan', label: 'Pemasukan', roles: ['super_admin', 'kepala_lembaga', 'bendahara'] },
      { id: 'keuangan-pengeluaran', label: 'Pengeluaran', roles: ['super_admin', 'kepala_lembaga', 'bendahara'] },
      { id: 'keuangan-pembayaran', label: 'Pembayaran Siswa', roles: ['super_admin', 'kepala_lembaga', 'bendahara'] },
      { id: 'keuangan-tunggakan', label: 'Tunggakan', roles: ['super_admin', 'kepala_lembaga', 'bendahara'] },
      { id: 'keuangan-laporan', label: 'Laporan Keuangan', roles: ['super_admin', 'kepala_lembaga', 'bendahara'] },
    ],
  },
  {
    id: 'laporan',
    label: 'Laporan',
    icon: FileBarChart2,
    roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru', 'bendahara'],
    items: [
      { id: 'laporan-siswa', label: 'Laporan Siswa', roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru', 'bendahara'] },
      { id: 'laporan-prestasi', label: 'Laporan Prestasi', roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru'] },
      { id: 'laporan-tahfidz', label: 'Laporan Tahfidz', roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru'] },
      { id: 'laporan-akademik', label: 'Laporan Akademik', roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru'] },
      { id: 'laporan-keuangan', label: 'Laporan Keuangan', roles: ['super_admin', 'kepala_lembaga', 'bendahara'] },
      { id: 'laporan-gabungan', label: 'Laporan Gabungan', roles: ['super_admin', 'kepala_lembaga'] },
    ],
  },
  {
    id: 'pengaturan',
    label: 'Pengaturan',
    icon: Settings,
    roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'bendahara'],
    items: [
      { id: 'pengaturan-pengguna', label: 'Manajemen Pengguna', roles: ['super_admin'] },
      { id: 'pengaturan-akses', label: 'Hak Akses', roles: ['super_admin'] },
      { id: 'pengaturan-lembaga', label: 'Pengaturan Lembaga', roles: ['super_admin', 'admin_lembaga'] },
      { id: 'pengaturan-tahun', label: 'Pengaturan Tahun Ajaran', roles: ['super_admin'] },
      { id: 'pengaturan-tahfidz', label: 'Pengaturan Target Tahfidz', roles: ['super_admin', 'admin_lembaga'] },
      { id: 'pengaturan-keuangan', label: 'Pengaturan Kategori Keuangan', roles: ['super_admin', 'bendahara'] },
      { id: 'pengaturan-log', label: 'Log Aktivitas', roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga'] },
    ],
  },
  {
    id: 'portal',
    label: 'Portal Orang Tua',
    icon: Users,
    roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru', 'bendahara'],
    items: [
      { id: 'portal-orangtua', label: 'Buka Portal Orang Tua', roles: ['super_admin', 'admin_lembaga', 'kepala_lembaga', 'guru', 'bendahara'] },
    ],
  },
];

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeSection,
  onSelectSection,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const { userProfile } = useAuth();
  const role = userProfile?.role || 'guru';
  const [emblemError, setEmblemError] = useState(false);

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    dashboard: true,
    master: true,
    prestasi: false,
    tahfidz: true,
    akademik: false,
    keuangan: true,
    laporan: false,
    pengaturan: false,
    portal: true,
  });

  const toggleGroup = (id: string) => {
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const visibleGroups = NAV_GROUPS.filter((g) => g.roles.includes(role))
    .map((g) => ({
      ...g,
      items: g.items.filter((item) => item.roles.includes(role)),
    }))
    .filter((g) => g.items.length > 0);

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-[264px]">
      {/* Brand Block */}
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200">
        <div className="flex items-center gap-3 min-w-0">
          {!emblemError ? (
            <img
              src="/src/assets/images/rqt_institutional_emblem_1796027737391.jpg"
              alt="Logo Rumah Qur'an Temi"
              referrerPolicy="no-referrer"
              onError={() => setEmblemError(true)}
              className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-lg bg-teal-700 text-white flex items-center justify-center font-display font-bold text-sm shrink-0">
              RQ
            </div>
          )}
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 truncate font-display">
              Rumah Qur&apos;an Temi
            </p>
            <p className="text-[11px] text-teal-700 font-medium truncate">
              Sistem Terpadu
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          aria-label="Tutup menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5" aria-label="Menu Utama">
        {visibleGroups.map((group) => {
          const Icon = group.icon;
          const isGroupActive = group.items.some((i) => i.id === activeSection);
          const isOpen = expandedGroups[group.id] || isGroupActive;

          return (
            <div key={group.id} className="space-y-0.5">
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  isGroupActive
                    ? 'text-teal-800 bg-teal-50/70'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className={`w-4 h-4 shrink-0 ${isGroupActive ? 'text-teal-700' : 'text-slate-400'}`} />
                  <span className="truncate">{group.label}</span>
                </span>
                {isOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
              </button>

              {isOpen && (
                <div className="pl-6 space-y-0.5 pt-0.5 pb-1">
                  {group.items.map((item) => {
                    const active = activeSection === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onSelectSection(item.id);
                          onCloseMobile();
                        }}
                        className={`w-full text-left px-3 py-1.5 rounded-md text-[13px] transition-colors cursor-pointer truncate ${
                          active
                            ? 'bg-teal-700 text-white font-medium'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Gold Accent Footer Identity */}
      <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/60">
        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <span>TKQ · SDIT · MDTU</span>
          <span className="font-semibold text-[#C8922B]">Terintegrasi</span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:block shrink-0 no-print">{sidebarContent}</aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 h-full">{sidebarContent}</aside>
        </div>
      )}
    </>
  );
}
