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
import { onAuthStateChanged, signOut, type User as FirebaseUser } from 'firebase/auth';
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

async function syncServerSessionCookie(firebaseUser: FirebaseUser | null): Promise<boolean> {
  try {
    if (!firebaseUser) {
      await fetch('/api/auth/session', { method: 'DELETE' });
      return true;
    }
    const idToken = await firebaseUser.getIdToken();
    const res = await fetch('/api/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export const AuthProvider = ({ children }: AuthProviderProps) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [retryCounter, setRetryCounter] = useState(0);
  const activeRunRef = useRef(0);

  const logout = useCallback(async () => {
    setAuthError(null);
    await syncServerSessionCookie(null);
    await signOut(auth);
    setUser(null);
  }, []);

  const retryAuth = useCallback(() => {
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

    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      const runId = ++activeRunRef.current;
      cleanupProfileListener();

      if (!firebaseUser) {
        await syncServerSessionCookie(null);
        if (runId !== activeRunRef.current) return;
        setUser(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      const sessionOk = await syncServerSessionCookie(firebaseUser);
      if (runId !== activeRunRef.current) return;

      if (!sessionOk) {
        await signOut(auth).catch(() => {});
        setUser(null);
        setAuthError('No se pudo establecer una sesión segura. Inicia sesión nuevamente.');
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
        (error) => {
          if (runId !== activeRunRef.current) return;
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
