/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Maximize2, ShieldAlert } from 'lucide-react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { DataProvider, useData } from './contexts/DataContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastContainer } from './components/ToastContainer';
import { LoginPage } from './components/LoginPage';
import { NAV_GROUPS, Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { DashboardMainPage } from './pages/DashboardMainPage';
import { MasterDataPage } from './pages/MasterDataPage';
import { AchievementsPage } from './pages/AchievementsPage';
import { TahfidzPage } from './pages/TahfidzPage';
import { AcademicPage } from './pages/AcademicPage';
import { FinancePage } from './pages/FinancePage';
import { ReportsCenterPage } from './pages/ReportsCenterPage';
import { SettingsPage } from './pages/SettingsPage';
import { ParentPortalPage } from './pages/ParentPortalPage';
import { NavSection } from './types';

function WorkspaceShell() {
  const { userProfile, authLoading } = useAuth();
  const { showToast } = useData();
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard-utama');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [copiedPortalLink, setCopiedPortalLink] = useState(false);
  const [showParentPortal, setShowParentPortal] = useState<boolean>(() => {
    try {
      return new URLSearchParams(window.location.search).get('portal') === 'orang-tua';
    } catch {
      return false;
    }
  });

  const portalPublicUrl = useMemo(() => {
    try {
      const url = new URL(window.location.href);
      url.search = '?portal=orang-tua';
      url.hash = '';
      return url.toString();
    } catch {
      return '?portal=orang-tua';
    }
  }, []);

  const exitFullParentPortal = () => {
    setShowParentPortal(false);
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get('portal') === 'orang-tua') {
        url.searchParams.delete('portal');
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      // Ignore history API error
    }
  };

  const copyPortalLink = async () => {
    try {
      await navigator.clipboard.writeText(portalPublicUrl);
      setCopiedPortalLink(true);
      showToast('success', 'Link Portal Disalin', 'Bagikan link ini ke orang tua / wali murid untuk akses tanpa login.');
      setTimeout(() => setCopiedPortalLink(false), 2500);
    } catch {
      showToast('info', 'Salin Manual Link Portal', portalPublicUrl);
    }
  };

  const isSectionAllowed = useMemo(() => {
    if (!userProfile) return false;
    for (const g of NAV_GROUPS) {
      const found = g.items.find((item) => item.id === activeSection);
      if (found) {
        return found.roles.includes(userProfile.role);
      }
    }
    return false;
  }, [activeSection, userProfile]);

  useEffect(() => {
    if (userProfile && !isSectionAllowed) {
      setActiveSection('dashboard-utama');
    }
  }, [userProfile, isSectionAllowed]);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F8FAFB] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-full border-3 border-teal-700 border-t-transparent animate-spin" />
          <p className="text-sm font-medium text-slate-600">
            Memuat Dashboard Terpadu Rumah Qur&apos;an Temi...
          </p>
        </div>
      </div>
    );
  }

  if (showParentPortal) {
    return (
      <ParentPortalPage
        onBackToLogin={exitFullParentPortal}
        backLabel={userProfile ? 'Kembali ke Dashboard' : 'Login Staf / Guru'}
      />
    );
  }

  if (!userProfile) {
    return <LoginPage onOpenParentPortal={() => setShowParentPortal(true)} />;
  }

  const renderSection = () => {
    if (!isSectionAllowed) {
      return (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-lg mx-auto mt-10">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-[#C8922B] flex items-center justify-center mx-auto mb-3">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-slate-900">Akses Modul Dibatasi</h2>
          <p className="text-sm text-slate-600 mt-1">
            Peran akun Anda tidak memiliki izin untuk membuka halaman ini.
          </p>
          <button
            type="button"
            onClick={() => setActiveSection('dashboard-utama')}
            className="mt-4 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
          >
            Kembali ke Dashboard Utama
          </button>
        </div>
      );
    }

    switch (activeSection) {
      case 'dashboard-utama':
        return <DashboardMainPage mode="utama" onNavigate={setActiveSection} />;
      case 'dashboard-lembaga':
        return <DashboardMainPage mode="lembaga" onNavigate={setActiveSection} />;

      case 'master-siswa':
        return <MasterDataPage tab="siswa" />;
      case 'master-guru':
        return <MasterDataPage tab="guru" />;
      case 'master-kelas':
        return <MasterDataPage tab="kelas" />;
      case 'master-mapel':
        return <MasterDataPage tab="mapel" />;
      case 'master-tahun':
      case 'pengaturan-tahun':
        return <MasterDataPage tab="tahun" />;

      case 'prestasi-dashboard':
        return <AchievementsPage tab="dashboard" />;
      case 'prestasi-data':
        return <AchievementsPage tab="data" />;
      case 'prestasi-riwayat':
        return <AchievementsPage tab="riwayat" />;

      case 'tahfidz-dashboard':
        return <TahfidzPage tab="dashboard" />;
      case 'tahfidz-tracking':
        return <TahfidzPage tab="tracking" />;
      case 'tahfidz-target':
      case 'pengaturan-tahfidz':
        return <TahfidzPage tab="target" />;
      case 'tahfidz-riwayat':
        return <TahfidzPage tab="riwayat" />;

      case 'akademik-dashboard':
        return <AcademicPage tab="dashboard" />;
      case 'akademik-input':
        return <AcademicPage tab="input" />;
      case 'akademik-rekap':
        return <AcademicPage tab="rekap" />;
      case 'akademik-riwayat':
        return <AcademicPage tab="riwayat" />;

      case 'keuangan-dashboard':
        return <FinancePage tab="dashboard" />;
      case 'keuangan-pemasukan':
        return <FinancePage tab="pemasukan" />;
      case 'keuangan-pengeluaran':
        return <FinancePage tab="pengeluaran" />;
      case 'keuangan-pembayaran':
        return <FinancePage tab="pembayaran" />;
      case 'keuangan-tunggakan':
        return <FinancePage tab="tunggakan" />;
      case 'keuangan-laporan':
        return <FinancePage tab="laporan" />;

      case 'laporan-siswa':
        return <ReportsCenterPage initialTab="siswa" />;
      case 'laporan-prestasi':
        return <ReportsCenterPage initialTab="prestasi" />;
      case 'laporan-tahfidz':
        return <ReportsCenterPage initialTab="tahfidz" />;
      case 'laporan-akademik':
        return <ReportsCenterPage initialTab="akademik" />;
      case 'laporan-keuangan':
        return <ReportsCenterPage initialTab="keuangan" />;
      case 'laporan-gabungan':
        return <ReportsCenterPage initialTab="gabungan" />;

      case 'pengaturan-pengguna':
        return <SettingsPage tab="pengguna" onNavigate={setActiveSection} />;
      case 'pengaturan-akses':
        return <SettingsPage tab="akses" onNavigate={setActiveSection} />;
      case 'pengaturan-lembaga':
        return <SettingsPage tab="lembaga" onNavigate={setActiveSection} />;
      case 'pengaturan-keuangan':
        return <SettingsPage tab="keuangan" onNavigate={setActiveSection} />;
      case 'pengaturan-log':
        return <SettingsPage tab="log" onNavigate={setActiveSection} />;

      case 'portal-orangtua':
        return (
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 font-display">
                  Portal Orang Tua / Wali Murid (Publik Tanpa Login)
                </p>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  Link khusus orang tua:{' '}
                  <span className="font-mono text-teal-800">{portalPublicUrl}</span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={copyPortalLink}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-teal-700 bg-teal-50 text-teal-800 text-xs font-semibold hover:bg-teal-100 cursor-pointer"
                >
                  {copiedPortalLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedPortalLink ? 'Link Tersalin' : 'Salin Link Portal'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowParentPortal(true)}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  Buka Layar Penuh
                </button>
              </div>
            </div>
            <ParentPortalPage
              embedded
              backLabel="Kembali ke Dashboard"
              onBackToLogin={() => setActiveSection('dashboard-utama')}
            />
          </div>
        );

      default:
        return <DashboardMainPage mode="utama" onNavigate={setActiveSection} />;
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFB] flex text-slate-900">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Header
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          onOpenMobileMenu={() => setMobileOpen(true)}
        />

        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          {renderSection()}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <DataProvider>
          <WorkspaceShell />
          <ToastContainer />
        </DataProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
