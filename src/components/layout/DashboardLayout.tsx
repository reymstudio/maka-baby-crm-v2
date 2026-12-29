"use client";

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { StoreProvider, useStoreContext } from '@/context/StoreContext';
import { ToastProvider } from '@/components/ui/Toast';
import { Sidebar } from './Sidebar';

function StoreErrorBanner() {
  const { error, retryStore } = useStoreContext();
  if (!error) return null;

  return (
    <div
      role="alert"
      className="mb-6 p-4 bg-red-50 border border-red-200 text-danger rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden"
    >
      <div className="flex items-center gap-3 text-sm font-medium">
        <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
        <span>{error}</span>
      </div>
      <button
        type="button"
        onClick={retryStore}
        className="btn btn-ghost text-xs py-2 px-3.5 shrink-0 self-start sm:self-auto"
      >
        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
        Reintentar
      </button>
    </div>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading, authError, retryAuth } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user && !authError) {
      router.replace('/login');
    }
  }, [loading, user, authError, router]);

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="min-h-dvh flex items-center justify-center bg-background"
      >
        <div className="animate-pulse flex flex-col items-center gap-4">
          <div className="w-12 h-12 bg-terracota rounded-full opacity-25" />
          <span className="text-muted font-medium">Verificando sesión...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    if (authError) {
      return (
        <main className="min-h-dvh flex items-center justify-center bg-background p-6">
          <div
            role="alert"
            className="glass-card max-w-md w-full p-8 text-center space-y-4"
          >
            <div className="w-12 h-12 rounded-2xl bg-red-50 text-danger flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-bold text-main">No se pudo iniciar la sesión</h1>
            <p className="text-sm text-muted">{authError}</p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
              <button type="button" onClick={retryAuth} className="btn btn-ghost justify-center">
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                Reintentar
              </button>
              <button
                type="button"
                onClick={() => router.replace('/login')}
                className="btn btn-primary justify-center"
              >
                Ir a Iniciar Sesión
              </button>
            </div>
          </div>
        </main>
      );
    }
    return null;
  }

  return (
    <ToastProvider>
      <StoreProvider>
        <div className="min-h-dvh flex bg-background">
          <Sidebar />
          <main
            id="main-content"
            tabIndex={-1}
            className="flex-1 min-w-0 lg:ml-64 xl:ml-72 p-4 sm:p-6 pt-[calc(5rem+env(safe-area-inset-top))] lg:pt-8 lg:pb-8 lg:px-6 xl:px-10 xl:py-10 transition-all duration-300 print:m-0 print:p-0 focus:outline-none"
          >
            {authError && (
              <div
                role="alert"
                className="mb-6 p-4 bg-red-50 border border-red-200 text-danger rounded-2xl flex items-center justify-between gap-3 print:hidden"
              >
                <span className="text-sm font-medium">{authError}</span>
                <button type="button" onClick={retryAuth} className="btn btn-ghost text-xs py-1.5 px-3">
                  Reintentar
                </button>
              </div>
            )}
            <StoreErrorBanner />
            {children}
          </main>
        </div>
      </StoreProvider>
    </ToastProvider>
  );
}
