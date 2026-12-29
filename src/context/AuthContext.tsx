"use client";

import {
  useContext,
  createContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import { onIdTokenChanged, signOut, type User as FirebaseUser } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db, initFirebaseAppCheck } from '@/lib/firebase';
import { User } from '@/types';
import { normalizeUser } from '@/services/firebase.service';
import { getFriendlyFirebaseError } from '@/lib/firebase-errors';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  authError: string | null;
  logout: () => Promise<void>;
  retryAuth: () => void;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  authError: null,
  logout: async () => {},
  retryAuth: () => {},
});

interface AuthProviderProps {
  children: React.ReactNode;
}

type SessionSyncResult = 'ok' | 'revoked' | 'error';

async function syncServerSessionCookie(
  firebaseUser: FirebaseUser | null
): Promise<SessionSyncResult> {
  try {
    if (!firebaseUser) {
      const res = await fetch('/api/auth/session', { method: 'DELETE' });
      return res.ok ? 'ok' : 'error';
    }
    const idToken = await firebaseUser.getIdToken();
    const res = await fetch('/api/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    if (res.ok) return 'ok';
    if (res.status === 401) return 'revoked';
    return 'error';
  } catch {
    return 'error';
  }
}

export const AuthProvider = ({ children }: AuthProviderProps) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [retryCounter, setRetryCounter] = useState(0);
  const activeRunRef = useRef(0);
  const activeUidRef = useRef<string | null>(null);
  const skipNextCookieDeleteRef = useRef(false);

  const logout = useCallback(async () => {
    setAuthError(null);
    skipNextCookieDeleteRef.current = true;
    await syncServerSessionCookie(null);
    await signOut(auth);
    activeUidRef.current = null;
    setUser(null);
  }, []);

  const retryAuth = useCallback(() => {
    activeUidRef.current = null;
    setLoading(true);
    setAuthError(null);
    setRetryCounter((prev) => prev + 1);
  }, []);

  useEffect(() => {
    void initFirebaseAppCheck();
  }, []);

  useEffect(() => {
    let profileUnsub: (() => void) | null = null;

    const cleanupProfileListener = () => {
      if (profileUnsub) {
        profileUnsub();
        profileUnsub = null;
      }
    };

    const unsubscribeAuth = onIdTokenChanged(auth, async (firebaseUser) => {
      // Si el token se refresca para el mismo usuario ya activo, solo renovar la cookie sin desmontar el listener
      if (firebaseUser && activeUidRef.current === firebaseUser.uid && profileUnsub) {
        const refreshStatus = await syncServerSessionCookie(firebaseUser);
        if (activeUidRef.current !== firebaseUser.uid) return;
        if (refreshStatus === 'revoked') {
          cleanupProfileListener();
          activeUidRef.current = null;
          skipNextCookieDeleteRef.current = true;
          await syncServerSessionCookie(null);
          await signOut(auth).catch(() => {});
          setUser(null);
          setAuthError('Tu sesión fue revocada. Inicia sesión nuevamente.');
        } else if (refreshStatus === 'error') {
          setAuthError(
            'No se pudo renovar la cookie de sesión. Revisa tu conexión si necesitas recargar la página.'
          );
        } else {
          setAuthError(null);
        }
        return;
      }

      const runId = ++activeRunRef.current;
      cleanupProfileListener();

      if (!firebaseUser) {
        activeUidRef.current = null;
        if (skipNextCookieDeleteRef.current) {
          skipNextCookieDeleteRef.current = false;
        } else {
          await syncServerSessionCookie(null);
        }
        if (runId !== activeRunRef.current) return;
        setUser(null);
        setLoading(false);
        return;
      }

      activeUidRef.current = firebaseUser.uid;
      setLoading(true);
      const sessionStatus = await syncServerSessionCookie(firebaseUser);
      if (runId !== activeRunRef.current) return;

      if (sessionStatus !== 'ok') {
        if (sessionStatus === 'revoked') {
          activeUidRef.current = null;
          skipNextCookieDeleteRef.current = true;
          await signOut(auth).catch(() => {});
          setAuthError('La sesión fue revocada o la cuenta está deshabilitada.');
        } else {
          setAuthError(
            'No se pudo establecer una sesión segura por un problema de conexión. Intenta nuevamente.'
          );
        }
        setUser(null);
        setLoading(false);
        return;
      }

      profileUnsub = onSnapshot(
        doc(db, 'users', firebaseUser.uid),
        async (snap) => {
          if (runId !== activeRunRef.current) return;

          // Política Fail-Closed: cuentas eliminadas o deshabilitadas no reciben rol Visita
          if (!snap.exists() || snap.data()?.disabled === true) {
            cleanupProfileListener();
            activeUidRef.current = null;
            skipNextCookieDeleteRef.current = true;
            await syncServerSessionCookie(null);
            await signOut(auth).catch(() => {});
            if (runId !== activeRunRef.current) return;
            setUser(null);
            setAuthError(
              'Tu cuenta no tiene un perfil activo o su acceso fue revocado. Contacta al administrador.'
            );
            setLoading(false);
            return;
          }

          const normalized = normalizeUser(firebaseUser.uid, {
            ...snap.data(),
            email: snap.data()?.email || firebaseUser.email || '',
            name:
              snap.data()?.name ||
              firebaseUser.displayName ||
              firebaseUser.email?.split('@')[0] ||
              'Usuario',
          });

          setAuthError(null);
          setUser(normalized);
          setLoading(false);
        },
        async (error) => {
          if (runId !== activeRunRef.current) return;
          const code =
            typeof error === 'object' && error !== null && 'code' in error
              ? String((error as { code: unknown }).code)
              : '';
          if (code === 'permission-denied' || code === 'firestore/permission-denied') {
            cleanupProfileListener();
            activeUidRef.current = null;
            skipNextCookieDeleteRef.current = true;
            await syncServerSessionCookie(null);
            await signOut(auth).catch(() => {});
            if (runId !== activeRunRef.current) return;
            setUser(null);
            setAuthError(
              'No tienes permisos para acceder a tu perfil. Contacta al administrador.'
            );
            setLoading(false);
            return;
          }
          setAuthError(
            getFriendlyFirebaseError(
              error,
              'No se pudo verificar tu perfil y permisos. Revisa tu conexión e intenta nuevamente.'
            )
          );
          setLoading(false);
        }
      );
    });

    return () => {
      activeRunRef.current += 1;
      activeUidRef.current = null;
      cleanupProfileListener();
      unsubscribeAuth();
    };
  }, [retryCounter]);

  const contextValue = useMemo(
    () => ({
      user,
      loading,
      authError,
      logout,
      retryAuth,
    }),
    [user, loading, authError, logout, retryAuth]
  );

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
};

export const useAuth = () => useContext(AuthContext);
