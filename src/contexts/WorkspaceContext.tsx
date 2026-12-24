import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  limit,
  where,
} from 'firebase/firestore';
import {
  db,
  OWNER_EMAIL,
  subscribeAuthState,
  testFirestoreConnection,
  generateDocId,
  handleFirestoreError,
  OperationType,
  parseFriendlyError,
  reloadCurrentUser,
  resolveGoogleRedirectResult,
  signOutUser,
} from '../lib/firebase';
import {
  AcademicYear,
  ModuleKey,
  Semester,
  UserProfile,
} from '../types/academic';

export interface ToastMessage {
  id: string;
  type: 'sukses' | 'error' | 'info';
  text: string;
}

interface WorkspaceContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserProfile | null;
  accessDenied: boolean;
  accessDeniedReason: string;
  emailUnverified: boolean;
  refreshAuthState: () => Promise<boolean>;
  isOwner: boolean;
  isAdmin: boolean;
  canEdit: boolean;
  canApprove: boolean;
  academicYears: AcademicYear[];
  semesters: Semester[];
  activeYearId: string;
  activeSemesterId: string;
  activeYear: AcademicYear | null;
  activeSemester: Semester | null;
  setActivePeriod: (yearId: string, semesterId: string) => void;
  refreshPeriods: () => Promise<void>;
  darkMode: boolean;
  toggleDarkMode: () => void;
  favorites: ModuleKey[];
  toggleFavorite: (mod: ModuleKey) => void;
  recentModules: ModuleKey[];
  recordRecentModule: (mod: ModuleKey) => void;
  toasts: ToastMessage[];
  showToast: (text: string, type?: ToastMessage['type']) => void;
  dismissToast: (id: string) => void;
  logActivity: (action: string, module: string, targetTitle: string) => Promise<void>;
  logout: () => Promise<void>;
  aiDrawerOpen: boolean;
  aiDrawerContext: { module: string; contextData?: string; onInsert?: (text: string) => void };
  openAiDrawer: (module: string, contextData?: string, onInsert?: (text: string) => void) => void;
  closeAiDrawer: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | undefined>(undefined);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);
  const [accessDeniedReason, setAccessDeniedReason] = useState('');
  const [emailUnverified, setEmailUnverified] = useState(false);

  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [activeYearId, setActiveYearId] = useState('');
  const [activeSemesterId, setActiveSemesterId] = useState('');

  const [darkMode, setDarkMode] = useState(() => {
    try {
      return localStorage.getItem('lentera97_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [favorites, setFavorites] = useState<ModuleKey[]>(() => {
    try {
      const saved = localStorage.getItem('lentera97_favorites');
      return saved ? (JSON.parse(saved) as ModuleKey[]) : ['dashboard', 'program', 'laporan'];
    } catch {
      return ['dashboard', 'program', 'laporan'];
    }
  });

  const [recentModules, setRecentModules] = useState<ModuleKey[]>(() => {
    try {
      const saved = localStorage.getItem('lentera97_recent');
      return saved ? (JSON.parse(saved) as ModuleKey[]) : ['dashboard'];
    } catch {
      return ['dashboard'];
    }
  });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [aiDrawerContext, setAiDrawerContext] = useState<{
    module: string;
    contextData?: string;
    onInsert?: (text: string) => void;
  }>({ module: 'Pusat Kendali' });

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('lentera97_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode]);

  // Startup connection check
  useEffect(() => {
    testFirestoreConnection();
  }, []);

  const showToast = useCallback((text: string, type: ToastMessage['type'] = 'info') => {
    const id = generateDocId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toggleDarkMode = useCallback(() => setDarkMode((prev) => !prev), []);

  const toggleFavorite = useCallback((mod: ModuleKey) => {
    setFavorites((prev) => {
      const next = prev.includes(mod) ? prev.filter((m) => m !== mod) : [...prev, mod];
      try {
        localStorage.setItem('lentera97_favorites', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const recordRecentModule = useCallback((mod: ModuleKey) => {
    setRecentModules((prev) => {
      const next = [mod, ...prev.filter((m) => m !== mod)].slice(0, 6);
      try {
        localStorage.setItem('lentera97_recent', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const loadPeriods = useCallback(async (uid: string, canBootstrap: boolean) => {
    try {
      const ySnap = await getDocs(
        query(collection(db, 'academic_years'), where('status', 'in', ['aktif', 'arsip', 'terkunci']), limit(25))
      );
      let loadedYears: AcademicYear[] = ySnap.docs.map((d) => ({ id: d.id, ...d.data() } as AcademicYear));

      const sSnap = await getDocs(
        query(collection(db, 'semesters'), where('status', 'in', ['aktif', 'arsip', 'terkunci']), limit(50))
      );
      let loadedSems: Semester[] = sSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Semester));

      // First-time structural period initialization for owner only
      if (loadedYears.length === 0 && canBootstrap) {
        const yId = 'tp_2026_2027';
        const s1Id = 'sem_2026_2027_1';
        const s2Id = 'sem_2026_2027_2';

        const yearPayload = {
          label: '2026/2027',
          startDate: '2026-07-13',
          endDate: '2027-06-25',
          status: 'aktif',
          isCurrent: true,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(doc(db, 'academic_years', yId), yearPayload);

        await setDoc(doc(db, 'semesters', s1Id), {
          academicYearId: yId,
          name: 'Semester 1',
          startDate: '2026-07-13',
          endDate: '2026-12-23',
          status: 'aktif',
          isCurrent: true,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await setDoc(doc(db, 'semesters', s2Id), {
          academicYearId: yId,
          name: 'Semester 2',
          startDate: '2027-01-04',
          endDate: '2027-06-25',
          status: 'aktif',
          isCurrent: false,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const ySnap2 = await getDocs(
          query(collection(db, 'academic_years'), where('status', 'in', ['aktif', 'arsip', 'terkunci']), limit(25))
        );
        loadedYears = ySnap2.docs.map((d) => ({ id: d.id, ...d.data() } as AcademicYear));
        const sSnap2 = await getDocs(
          query(collection(db, 'semesters'), where('status', 'in', ['aktif', 'arsip', 'terkunci']), limit(50))
        );
        loadedSems = sSnap2.docs.map((d) => ({ id: d.id, ...d.data() } as Semester));
      }

      loadedYears.sort((a, b) => b.label.localeCompare(a.label));
      loadedSems.sort((a, b) => a.name.localeCompare(b.name));
      setAcademicYears(loadedYears);
      setSemesters(loadedSems);

      const savedYear = localStorage.getItem('lentera97_active_year');
      const savedSem = localStorage.getItem('lentera97_active_sem');
      const chosenYear =
        loadedYears.find((y) => y.id === savedYear) ||
        loadedYears.find((y) => y.isCurrent) ||
        loadedYears[0];
      if (chosenYear) {
        setActiveYearId(chosenYear.id);
        const yearSems = loadedSems.filter((s) => s.academicYearId === chosenYear.id);
        const chosenSem =
          yearSems.find((s) => s.id === savedSem) ||
          yearSems.find((s) => s.isCurrent) ||
          yearSems[0];
        if (chosenSem) setActiveSemesterId(chosenSem.id);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'academic_years');
    }
  }, []);

  const refreshPeriods = useCallback(async () => {
    if (!firebaseUser || !profile) return;
    await loadPeriods(firebaseUser.uid, profile.role === 'owner' || profile.role === 'admin');
  }, [firebaseUser, profile, loadPeriods]);

  // Listen to Firebase Auth state & complete redirect sign-in if returning from Google
  useEffect(() => {
    resolveGoogleRedirectResult().catch((err) => {
      showToast(parseFriendlyError(err), 'error');
    });
    const loadProfileForUser = async (user: User | null) => {
      setFirebaseUser(user);
      setAccessDenied(false);
      setAccessDeniedReason('');
      setEmailUnverified(false);

      if (!user) {
        setProfile(null);
        setAuthReady(true);
        return;
      }

      if (!user.emailVerified) {
        setProfile(null);
        setEmailUnverified(true);
        setAuthReady(true);
        return;
      }

      try {
        const userRef = doc(db, 'users', user.uid);
        let snap = await getDoc(userRef);

        if (!snap.exists()) {
          // Bootstrap owner account automatically if email matches and is verified
          if (user.emailVerified && user.email === OWNER_EMAIL) {
            await setDoc(userRef, {
              uid: user.uid,
              email: user.email,
              displayName: user.displayName || 'Wakasek Akademik',
              title: 'Wakil Kepala Sekolah Bidang Akademik',
              role: 'owner',
              active: true,
              photoURL: user.photoURL || '',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            snap = await getDoc(userRef);
          } else {
            // Check whether this user has an email invitation
            setProfile(null);
            setAccessDenied(true);
            setAccessDeniedReason(
              'Akun Anda belum terdaftar sebagai anggota aktif tim akademik SMP Negeri 97 Jakarta. Silakan hubungi Pemilik Aplikasi (Wakasek Akademik) untuk mendapatkan undangan akses.'
            );
            setAuthReady(true);
            return;
          }
        }

        const loadedProfile = { id: snap.id, ...snap.data() } as UserProfile;
        if (!loadedProfile.active) {
          setProfile(null);
          setAccessDenied(true);
          setAccessDeniedReason(
            'Akses akun Anda sedang dinonaktifkan. Hubungi Wakasek Akademik untuk informasi lebih lanjut.'
          );
          setAuthReady(true);
          return;
        }

        setProfile(loadedProfile);
        await loadPeriods(user.uid, loadedProfile.role === 'owner' || loadedProfile.role === 'admin');
      } catch (err) {
        console.error('Auth profile error:', err);
        setAccessDenied(true);
        setAccessDeniedReason(parseFriendlyError(err));
      } finally {
        setAuthReady(true);
      }
    };

    const unsub = subscribeAuthState((user) => {
      loadProfileForUser(user);
    });
    return unsub;
  }, [loadPeriods, showToast]);

  const refreshAuthState = useCallback(async (): Promise<boolean> => {
    const refreshed = await reloadCurrentUser();
    if (refreshed && refreshed.emailVerified) {
      setEmailUnverified(false);
      setAuthReady(false);
      try {
        const userRef = doc(db, 'users', refreshed.uid);
        let snap = await getDoc(userRef);
        if (!snap.exists() && refreshed.email === OWNER_EMAIL) {
          await setDoc(userRef, {
            uid: refreshed.uid,
            email: refreshed.email,
            displayName: refreshed.displayName || 'Wakasek Akademik',
            title: 'Wakil Kepala Sekolah Bidang Akademik',
            role: 'owner',
            active: true,
            photoURL: refreshed.photoURL || '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          snap = await getDoc(userRef);
        }
        if (snap.exists()) {
          const loadedProfile = { id: snap.id, ...snap.data() } as UserProfile;
          if (loadedProfile.active) {
            setProfile(loadedProfile);
            setAccessDenied(false);
            await loadPeriods(refreshed.uid, loadedProfile.role === 'owner' || loadedProfile.role === 'admin');
            return true;
          }
        }
        setAccessDenied(true);
        setAccessDeniedReason(
          'Akun Anda belum terdaftar sebagai anggota aktif tim akademik SMP Negeri 97 Jakarta. Silakan hubungi Pemilik Aplikasi (Wakasek Akademik) untuk mendapatkan undangan akses.'
        );
      } catch (err) {
        setAccessDenied(true);
        setAccessDeniedReason(parseFriendlyError(err));
      } finally {
        setAuthReady(true);
      }
      return true;
    }
    return false;
  }, [loadPeriods]);

  const setActivePeriod = useCallback((yearId: string, semesterId: string) => {
    setActiveYearId(yearId);
    setActiveSemesterId(semesterId);
    try {
      localStorage.setItem('lentera97_active_year', yearId);
      localStorage.setItem('lentera97_active_sem', semesterId);
    } catch {
      // ignore
    }
  }, []);

  const logActivity = useCallback(
    async (action: string, module: string, targetTitle: string) => {
      if (!firebaseUser || !profile) return;
      try {
        const logId = generateDocId('log');
        await setDoc(doc(db, 'activity_logs', logId), {
          actorUid: firebaseUser.uid,
          actorName: profile.displayName || profile.email,
          action: action.slice(0, 80),
          module: module.slice(0, 80),
          targetTitle: targetTitle.slice(0, 200) || '-',
          createdAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking audit log
      }
    },
    [firebaseUser, profile]
  );

  const logout = useCallback(async () => {
    await signOutUser();
    setProfile(null);
    setFirebaseUser(null);
    setAccessDenied(false);
  }, []);

  const openAiDrawer = useCallback(
    (module: string, contextData?: string, onInsert?: (text: string) => void) => {
      setAiDrawerContext({ module, contextData, onInsert });
      setAiDrawerOpen(true);
    },
    []
  );

  const closeAiDrawer = useCallback(() => setAiDrawerOpen(false), []);

  const activeYear = academicYears.find((y) => y.id === activeYearId) || null;
  const activeSemester = semesters.find((s) => s.id === activeSemesterId) || null;

  const isOwner = profile?.role === 'owner' || (firebaseUser?.email === OWNER_EMAIL && Boolean(firebaseUser?.emailVerified));
  const isAdmin = isOwner || profile?.role === 'admin';
  const canEdit = isAdmin || profile?.role === 'editor';
  const canApprove = isAdmin;

  return (
    <WorkspaceContext.Provider
      value={{
        authReady,
        firebaseUser,
        profile,
        accessDenied,
        accessDeniedReason,
        emailUnverified,
        refreshAuthState,
        isOwner,
        isAdmin,
        canEdit,
        canApprove,
        academicYears,
        semesters,
        activeYearId,
        activeSemesterId,
        activeYear,
        activeSemester,
        setActivePeriod,
        refreshPeriods,
        darkMode,
        toggleDarkMode,
        favorites,
        toggleFavorite,
        recentModules,
        recordRecentModule,
        toasts,
        showToast,
        dismissToast,
        logActivity,
        logout,
        aiDrawerOpen,
        aiDrawerContext,
        openAiDrawer,
        closeAiDrawer,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace harus digunakan di dalam WorkspaceProvider');
  return ctx;
}
