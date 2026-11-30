import React, { useState } from 'react';
import { Lock, UserCheck, Eye, EyeOff, ArrowRight, ShieldCheck, RefreshCw, Users, Search } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { FIREBASE_PROJECT_ID } from '../firebase';

export function LoginPage({ onOpenParentPortal }: { onOpenParentPortal?: () => void }) {
  const {
    loginWithEmail,
    loginWithGoogle,
    authError,
    clearAuthError,
    needsVerification,
    notInvitedEmail,
    firebaseUser,
    resendVerification,
    refreshAuth,
    logout,
  } = useAuth();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [bannerError, setBannerError] = useState(false);
  const [emblemError, setEmblemError] = useState(false);

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await loginWithEmail(identifier, password);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setSubmitting(true);
    try {
      await loginWithGoogle();
    } finally {
      setSubmitting(false);
    }
  };

  // Email verification holding state
  if (needsVerification && firebaseUser) {
    return (
      <div className="min-h-screen bg-[#F8FAFB] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8">
          <div className="w-11 h-11 rounded-lg bg-amber-50 text-[#C8922B] flex items-center justify-center mb-4">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 font-display mb-2">
            Verifikasi Email Diperlukan
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed mb-5">
            Akun <span className="font-semibold text-slate-900">{firebaseUser.email}</span> belum terverifikasi.
            Jika Anda didaftarkan tanpa kata sandi oleh admin, silakan buka tautan verifikasi atau minta Super Admin membuatkan akun langsung (username/sandi).
          </p>
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={refreshAuth}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Saya Sudah Verifikasi, Muat Ulang
            </button>
            <button
              type="button"
              onClick={resendVerification}
              className="w-full px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Kirim Ulang Email Verifikasi
            </button>
            <button
              type="button"
              onClick={logout}
              className="w-full px-4 py-2 text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Gunakan Akun Lain
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Uninvited user holding state
  if (notInvitedEmail) {
    return (
      <div className="min-h-screen bg-[#F8FAFB] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8">
          <h2 className="text-xl font-bold text-slate-900 font-display mb-2">
            Akun Belum Terdaftar di Lembaga
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed mb-5">
            Akun <span className="font-semibold text-slate-900">{notInvitedEmail}</span> belum
            memiliki penugasan hak akses (Super Admin, Admin Lembaga, Kepala Lembaga, Guru, atau Bendahara)
            pada Sistem Rumah Qur&apos;an Temi.
          </p>
          <p className="text-xs text-slate-500 mb-6 bg-slate-50 border border-slate-200 rounded-lg p-3 leading-relaxed">
            Minta Super Admin untuk mendaftarkan akun Anda di menu{' '}
            <span className="font-semibold text-slate-700">Pengaturan &rarr; Manajemen Pengguna</span>,
            lalu masuk kembali.
          </p>
          <button
            type="button"
            onClick={logout}
            className="w-full px-4 py-2.5 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 cursor-pointer"
          >
            Kembali ke Halaman Login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFB] grid lg:grid-cols-12">
      {/* Left Institutional Showcase Panel */}
      <div className="hidden lg:flex lg:col-span-7 relative overflow-hidden bg-teal-900 text-white flex-col justify-between p-10">
        {!bannerError && (
          <img
            src="/src/assets/images/rqt_campus_courtyard_1796027737770.jpg"
            alt="Lingkungan Pendidikan Rumah Qur'an Temi"
            referrerPolicy="no-referrer"
            onError={() => setBannerError(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-35"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-br from-teal-950/90 via-teal-900/80 to-slate-900/85" />

        <div className="relative z-10 flex items-center gap-3.5">
          {!emblemError ? (
            <img
              src="/src/assets/images/rqt_institutional_emblem_1796027737391.jpg"
              alt="Lambang Rumah Qur'an Temi"
              referrerPolicy="no-referrer"
              onError={() => setEmblemError(true)}
              className="w-11 h-11 rounded-lg object-cover bg-white p-0.5"
            />
          ) : (
            <div className="w-11 h-11 rounded-lg bg-white text-teal-800 flex items-center justify-center font-bold">
              RQ
            </div>
          )}
          <div>
            <p className="text-base font-bold font-display tracking-tight">
              Rumah Qur&apos;an Temi
            </p>
            <p className="text-xs text-teal-200">
              Sistem Informasi Manajemen &amp; Dashboard Terpadu
            </p>
          </div>
        </div>

        <div className="relative z-10 max-w-xl space-y-6">
          <h2 className="text-3xl font-bold font-display leading-tight text-balance">
            Satu Pusat Kendali Akademik, Tahfidz Al-Qur&apos;an, Prestasi, dan Keuangan Lembaga.
          </h2>
          <p className="text-sm text-teal-100/90 leading-relaxed">
            Mengintegrasikan pengelolaan data secara tertib, terukur, dan transparan bagi
            pimpinan yayasan, kepala lembaga, dewan guru, dan bendahara.
          </p>

          <div className="grid grid-cols-3 gap-4 pt-2 border-t border-white/15">
            <div>
              <p className="text-xs font-semibold text-[#F5C56B]">01. TKQ</p>
              <p className="text-sm font-medium mt-0.5">TKQ Rumah Qur&apos;an Temi</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-[#F5C56B]">02. SDIT</p>
              <p className="text-sm font-medium mt-0.5">SDIT H. Maksudi Temi</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-[#F5C56B]">03. MDTU</p>
              <p className="text-sm font-medium mt-0.5">MDTU Qur&apos;ani Temi</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs text-teal-200/80">
            Yayasan Pendidikan Rumah Qur&apos;an Temi · Pemisahan Data &amp; Hak Akses Terverifikasi
          </p>
          {onOpenParentPortal && (
            <button
              type="button"
              onClick={onOpenParentPortal}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 text-[#F5C56B]" />
              Portal Orang Tua (Tanpa Login)
            </button>
          )}
        </div>
      </div>

      {/* Right Login Card */}
      <div className="lg:col-span-5 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-7 sm:p-8">
          <div className="mb-7">
            <div className="flex items-center gap-2.5 lg:hidden mb-4">
              <div className="w-9 h-9 rounded-lg bg-teal-700 text-white flex items-center justify-center font-bold text-sm">
                RQ
              </div>
              <span className="font-bold text-slate-900 font-display">
                Rumah Qur&apos;an Temi
              </span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 font-display">
              Masuk ke Dashboard
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Khusus pengurus, pimpinan, guru, dan bendahara lembaga.
            </p>
          </div>

          {onOpenParentPortal && (
            <div className="mb-6 p-4 rounded-xl bg-teal-50/80 border border-teal-200">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0 mt-0.5">
                  <Users className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-900">
                    Orang Tua / Wali Murid?
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Cari nama siswa untuk melihat nilai terpublikasi, prestasi, hafalan, dan rapor tanpa perlu login.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenParentPortal}
                    className="mt-3 w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5" />
                    Buka Portal Orang Tua (Cari Nama Siswa)
                  </button>
                </div>
              </div>
            </div>
          )}

          {authError && (
            <div className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
              {authError}
            </div>
          )}

          <form onSubmit={handleEmailSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-identifier" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Username atau Email
              </label>
              <div className="relative">
                <UserCheck className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="login-identifier"
                  type="text"
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => {
                    clearAuthError();
                    setIdentifier(e.target.value);
                  }}
                  placeholder="cth. guru.fauzi atau nama@email.com"
                  className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Kata Sandi
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    clearAuthError();
                    setPassword(e.target.value);
                  }}
                  placeholder="Masukkan kata sandi"
                  className="w-full h-10 pl-9 pr-10 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-10 rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <span>{submitting ? 'Memeriksa Akun...' : 'Masuk dengan Username / Email'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-xs text-slate-400">atau</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={submitting}
            className="w-full h-10 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 transition-colors flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
              <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
              <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
            </svg>
            Masuk dengan Google
          </button>

          <div className="mt-6 pt-5 border-t border-slate-100 text-[11px] text-slate-500 space-y-1.5 leading-relaxed">
            <p className="font-semibold text-slate-700">Catatan Login Guru &amp; Staf:</p>
            <p>
              Guru yang dibuatkan akun oleh Super Admin dapat langsung masuk menggunakan{' '}
              <span className="font-medium text-slate-700">Username / Email &amp; Kata Sandi</span>{' '}
              tanpa perlu verifikasi email (pastikan penyedia <span className="font-medium">Email/Password</span> aktif di Firebase Console proyek{' '}
              <span className="font-mono text-slate-700">{FIREBASE_PROJECT_ID}</span>).
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
