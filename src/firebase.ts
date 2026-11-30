import { initializeApp, getApps, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, sendEmailVerification, signOut } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const BOOTSTRAP_SUPER_ADMIN_EMAIL = 'kaniaisnaeni723@gmail.com';
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Koneksi Firestore terputus. Periksa konfigurasi Firebase.');
    }
  }
}

testConnection();

export const STAFF_EMAIL_DOMAIN = 'staff.rqtemi.id';

export function isValidStaffUsername(username: string): boolean {
  const norm = username.trim().toLowerCase();
  return norm.length >= 3 && norm.length <= 60 && /^[a-z0-9._-]+$/.test(norm);
}

export function resolveStaffAuthEmail(identifier: string): { authEmail: string; username?: string } {
  const trimmed = identifier.trim().toLowerCase();
  if (trimmed.includes('@')) {
    return { authEmail: trimmed };
  }
  return {
    authEmail: `${trimmed}@${STAFF_EMAIL_DOMAIN}`,
    username: trimmed,
  };
}

export function formatFirestoreErrorMessage(err: unknown, fallback = 'Terjadi kesalahan saat menyimpan data.'): string {
  if (!err) return fallback;
  let raw = err instanceof Error ? err.message : String(err);
  let pathInfo = '';
  try {
    const parsed = JSON.parse(raw) as { error?: string; path?: string };
    if (parsed && typeof parsed.error === 'string') {
      raw = parsed.error;
      if (parsed.path) pathInfo = ` (${parsed.path})`;
    }
  } catch {
    // raw is already plain text
  }
  const lower = raw.toLowerCase();
  if (lower.includes('permission_denied') || lower.includes('permission-denied') || lower.includes('insufficient permissions')) {
    return `Akses ditolak atau format data belum sesuai aturan keamanan${pathInfo}. Pastikan kolom wajib terisi benar dan lembaga sudah tersedia.`;
  }
  if (lower.includes('unavailable') || lower.includes('offline') || lower.includes('network')) {
    return 'Koneksi ke server database sedang terganggu. Periksa internet Anda lalu coba lagi.';
  }
  if (lower.includes('invalid-argument')) {
    return `Format isian tidak valid${pathInfo}. Periksa kembali angka, tanggal, atau panjang teks.`;
  }
  if (raw && raw.length <= 180) {
    return raw;
  }
  return fallback;
}

/**
 * Provisions an Email/Password or Username/Password account using an isolated secondary Firebase App
 * so the currently signed-in Super Admin remains authenticated.
 */
export async function provisionSecondaryEmailUser(
  email: string,
  password: string,
  options?: { sendVerification?: boolean }
): Promise<{ uid: string; verificationSent: boolean }> {
  const secondaryName = `SecondaryProvision_${Date.now()}`;
  const existing = getApps().find((a) => a.name === secondaryName);
  const secondaryApp = existing ?? initializeApp(firebaseConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);
  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, email, password);
    let verificationSent = false;
    if (options?.sendVerification) {
      try {
        await sendEmailVerification(cred.user);
        verificationSent = true;
      } catch {
        verificationSent = false;
      }
    }
    const uid = cred.user.uid;
    await signOut(secondaryAuth);
    return { uid, verificationSent };
  } finally {
    await deleteApp(secondaryApp).catch(() => undefined);
  }
}
