import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function isInsideIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signInWithGoogleRedirect(): Promise<void> {
  await signInWithRedirect(auth, googleProvider);
}

export async function resolveGoogleRedirectResult(): Promise<User | null> {
  const result = await getRedirectResult(auth);
  return result?.user ?? null;
}

export async function signOutUser(): Promise<void> {
  await firebaseSignOut(auth);
}

export function subscribeAuthState(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, callback);
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Koneksi Firebase terputus. Periksa konfigurasi Firebase.');
    }
    return false;
  }
}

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
  const rawMessage = error instanceof Error ? error.message : String(error);
  const errInfo: FirestoreErrorInfo = {
    error: rawMessage,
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
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function parseFriendlyError(error: unknown): string {
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code?: unknown }).code || '')
    : '';
  const text = error instanceof Error ? error.message : String(error);
  if (text.includes('Quota exceeded')) {
    return 'Batas penggunaan harian basis data telah tercapai. Kuota akan diperbarui kembali keesokan hari.';
  }
  if (text.includes('Missing or insufficient permissions') || text.includes('PERMISSION_DENIED')) {
    return 'Anda belum memiliki kewenangan untuk melakukan tindakan ini pada modul tersebut.';
  }
  if (code === 'auth/unauthorized-domain' || text.includes('unauthorized-domain')) {
    return 'Domain website ini belum terdaftar di Authorized domains pada Firebase Authentication.';
  }
  if (code === 'auth/popup-closed-by-user' || text.includes('popup-closed-by-user')) {
    return 'Jendela masuk Google ditutup sebelum proses selesai.';
  }
  if (code === 'auth/cancelled-popup-request' || text.includes('cancelled-popup-request')) {
    return 'Permintaan masuk sebelumnya dibatalkan. Silakan tekan tombol Masuk kembali.';
  }
  if (code === 'auth/popup-blocked' || text.includes('popup-blocked')) {
    return 'Jendela sembul diblokir oleh peramban. Gunakan mode pengalihan (tanpa popup) atau buka halaman login di tab baru.';
  }
  try {
    const parsed = JSON.parse(text);
    if (parsed?.error) {
      if (String(parsed.error).includes('insufficient permissions')) {
        return 'Akses ditolak oleh kebijakan keamanan. Pastikan akun Anda terdaftar aktif sebagai anggota tim.';
      }
      return String(parsed.error);
    }
  } catch {
    // Plain error message
  }
  return text || 'Terjadi kendala saat memproses permintaan.';
}

export function generateDocId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export const OWNER_EMAIL = 'muhammaddarmawan602@guru.smp.belajar.id';
