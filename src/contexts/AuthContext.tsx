import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  sendEmailVerification,
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import {
  auth,
  db,
  BOOTSTRAP_SUPER_ADMIN_EMAIL,
  FIREBASE_PROJECT_ID,
  handleFirestoreError,
  OperationType,
  resolveStaffAuthEmail,
} from '../firebase';
import { UserProfile, UserInvite } from '../types';
import { recordActivityLog } from '../services/firestoreService';

interface AuthContextValue {
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  authLoading: boolean;
  authError: string | null;
  needsVerification: boolean;
  notInvitedEmail: string | null;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (identifier: string, password: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  refreshAuth: () => Promise<void>;
  logout: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [notInvitedEmail, setNotInvitedEmail] = useState<string | null>(null);

  const syncUserProfile = useCallback(async (user: User | null) => {
    if (!user) {
      setUserProfile(null);
      setNeedsVerification(false);
      setNotInvitedEmail(null);
      setAuthLoading(false);
      return;
    }

    const emailNorm = (user.email || '').trim().toLowerCase();

    try {
      // 1. Cek dokumen /users/{uid} terlebih dahulu agar akun yang dibuat langsung oleh Super Admin
      // (baik dengan username maupun email apa saja) dapat langsung masuk tanpa menunggu verifikasi email.
      const userRef = doc(db, 'users', user.uid);
      const userSnap = await getDoc(userRef);

      if (userSnap.exists()) {
        setNeedsVerification(false);
        const data = userSnap.data() as UserProfile;
        if (!data.isActive) {
          setUserProfile(null);
          setAuthError('Akun Anda sedang dinonaktifkan oleh Super Admin. Silakan hubungi pengelola sistem.');
          setAuthLoading(false);
          return;
        }
        setUserProfile(data);
        setNotInvitedEmail(null);
        setAuthLoading(false);
        return;
      }

      // 2. Untuk pendaftaran/klaim mandiri lewat email yang belum diprovisi oleh Super Admin,
      // tetap wajibkan emailVerified (mis. login Google atau tautan verifikasi email).
      if (!user.emailVerified) {
        setUserProfile(null);
        setNeedsVerification(true);
        setNotInvitedEmail(null);
        setAuthLoading(false);
        return;
      }

      setNeedsVerification(false);

      // 3. First-time bootstrap Super Admin
      if (emailNorm === BOOTSTRAP_SUPER_ADMIN_EMAIL) {
        const profilePayload: UserProfile = {
          uid: user.uid,
          email: emailNorm,
          displayName: user.displayName || "Super Admin Rumah Qur'an Temi",
          role: 'super_admin',
          institutionId: 'all',
          isActive: true,
        };
        await setDoc(userRef, {
          ...profilePayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setUserProfile(profilePayload);
        setNotInvitedEmail(null);
        setAuthLoading(false);
        return;
      }

      // 4. Klaim undangan dari user_invites/{email}
      const inviteRef = doc(db, 'user_invites', emailNorm);
      const inviteSnap = await getDoc(inviteRef);
      if (inviteSnap.exists()) {
        const invite = inviteSnap.data() as UserInvite;
        const profilePayload: UserProfile = {
          uid: user.uid,
          email: emailNorm,
          ...(invite.username ? { username: invite.username } : {}),
          displayName: invite.displayName || user.displayName || emailNorm.split('@')[0],
          role: invite.role,
          institutionId: invite.institutionId,
          isActive: invite.isActive,
        };
        await setDoc(userRef, {
          ...profilePayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (!invite.isActive) {
          setUserProfile(null);
          setAuthError('Akun Anda belum diaktifkan. Hubungi Super Admin.');
        } else {
          setUserProfile(profilePayload);
          setNotInvitedEmail(null);
        }
        setAuthLoading(false);
        return;
      }

      setUserProfile(null);
      setNotInvitedEmail(emailNorm);
      setAuthLoading(false);
    } catch (err) {
      setAuthLoading(false);
      handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthLoading(true);
      syncUserProfile(user).catch((err) => {
        console.error(err);
        setAuthError('Gagal memuat profil pengguna. Silakan muat ulang halaman.');
        setAuthLoading(false);
      });
    });
    return () => unsub();
  }, [syncUserProfile]);

  const loginWithGoogle = async () => {
    setAuthError(null);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      const cred = await signInWithPopup(auth, provider);
      if (cred.user?.emailVerified) {
        await recordActivityLog({
          institutionId: 'all',
          userId: cred.user.uid,
          userName: cred.user.displayName || cred.user.email || 'Pengguna',
          userRole: 'auth',
          action: 'AUTH',
          module: 'Autentikasi',
          description: `Login Google berhasil (${cred.user.email})`,
        });
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Jendela login Google ditutup sebelum selesai.');
      } else {
        setAuthError(`Gagal masuk dengan Google (${code || 'kesalahan jaringan'}).`);
      }
    }
  };

  const loginWithEmail = async (identifier: string, password: string) => {
    setAuthError(null);
    const trimmed = identifier.trim();
    if (!trimmed || !password) {
      setAuthError('Username / Email dan kata sandi wajib diisi.');
      return;
    }
    const { authEmail, username } = resolveStaffAuthEmail(trimmed);
    if (username && !/^[a-z0-9._-]+$/.test(username)) {
      setAuthError('Format username hanya boleh huruf kecil, angka, titik (.), garis bawah (_), atau strip (-).');
      return;
    }
    try {
      const cred = await signInWithEmailAndPassword(auth, authEmail, password);
      if (cred.user) {
        await recordActivityLog({
          institutionId: 'all',
          userId: cred.user.uid,
          userName: cred.user.displayName || username || cred.user.email || 'Pengguna',
          userRole: 'auth',
          action: 'AUTH',
          module: 'Autentikasi',
          description: `Login ${username ? `username @${username}` : 'email'} berhasil (${cred.user.email})`,
        });
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setAuthError(
          `Penyedia login Email/Password belum diaktifkan di proyek Firebase (${FIREBASE_PROJECT_ID}). Buka Firebase Console -> Authentication -> Sign-in method -> aktifkan Email/Password, atau gunakan tombol "Masuk dengan Google".`
        );
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found' ||
        code === 'auth/invalid-email'
      ) {
        setAuthError('Username / Email atau kata sandi tidak cocok.');
      } else if (code === 'auth/too-many-requests') {
        setAuthError('Terlalu banyak percobaan login. Silakan tunggu beberapa saat.');
      } else {
        setAuthError(`Gagal masuk (${code || 'periksa koneksi internet Anda'}).`);
      }
    }
  };

  const resendVerification = async () => {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      setAuthError(null);
    } catch {
      setAuthError('Gagal mengirim ulang email verifikasi. Coba beberapa menit lagi.');
    }
  };

  const refreshAuth = async () => {
    if (!auth.currentUser) return;
    setAuthLoading(true);
    await auth.currentUser.reload();
    await syncUserProfile(auth.currentUser);
  };

  const logout = async () => {
    if (userProfile) {
      await recordActivityLog({
        institutionId: userProfile.institutionId,
        userId: userProfile.uid,
        userName: userProfile.displayName,
        userRole: userProfile.role,
        action: 'AUTH',
        module: 'Autentikasi',
        description: `Pengguna ${userProfile.displayName} keluar dari sistem`,
      });
    }
    await signOut(auth);
    setUserProfile(null);
    setAuthError(null);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        userProfile,
        authLoading,
        authError,
        needsVerification,
        notInvitedEmail,
        loginWithGoogle,
        loginWithEmail,
        resendVerification,
        refreshAuth,
        logout,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus digunakan di dalam AuthProvider');
  return ctx;
}
