"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ToastType = 'success' | 'info' | 'error';

interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const AUTO_DISMISS_MS = 4000;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextIdRef = useRef(0);
  const timersRef = useRef<Map<number, number>>(new Map());

  const dismissToast = useCallback((id: number) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastType = 'success') => {
      nextIdRef.current += 1;
      const id = nextIdRef.current;

      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);

      // Los errores permanecen visibles hasta que el usuario los cierre
      if (type !== 'error') {
        const timer = window.setTimeout(() => {
          dismissToast(id);
        }, AUTO_DISMISS_MS);
        timersRef.current.set(id, timer);
      }
    },
    [dismissToast]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const value = useMemo<ToastContextValue>(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-full sm:max-w-sm z-[60] flex flex-col gap-2 pointer-events-none pb-[env(safe-area-inset-bottom)] print:hidden"
        aria-label="Notificaciones"
      >
        {toasts.map((toast) => {
          const isError = toast.type === 'error';
          const isSuccess = toast.type === 'success';
          return (
            <div
              key={toast.id}
              role={isError ? 'alert' : 'status'}
              aria-live={isError ? 'assertive' : 'polite'}
              className={cn(
                'pointer-events-auto flex items-start gap-3 p-3.5 rounded-2xl border shadow-lg text-sm font-medium animate-[toast-in_180ms_ease-out]',
                isError && 'bg-red-50 border-red-200 text-danger',
                isSuccess && 'bg-white border-green-200 text-green-900',
                !isError && !isSuccess && 'bg-white border-border text-main'
              )}
            >
              {isError ? (
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-danger" aria-hidden="true" />
              ) : isSuccess ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-green-700" aria-hidden="true" />
              ) : (
                <Info className="w-5 h-5 shrink-0 mt-0.5 text-primary" aria-hidden="true" />
              )}
              <span className="flex-1 leading-snug">{toast.message}</span>
              <button
                type="button"
                aria-label="Cerrar notificación"
                onClick={() => dismissToast(toast.id)}
                className="w-8 h-8 -my-1 -mr-1 rounded-lg flex items-center justify-center text-muted hover:bg-black/5 hover:text-main shrink-0 transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast debe utilizarse dentro de ToastProvider.');
  }
  return ctx;
}
