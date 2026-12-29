"use client";

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { auth } from '@/lib/firebase';
import { useAuth } from '@/context/AuthContext';
import { getFriendlyFirebaseError } from '@/lib/firebase-errors';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [resetStatus, setResetStatus] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);

  const router = useRouter();
  const { user, loading: authLoading, authError } = useAuth();

  useEffect(() => {
    if (!authLoading && user) {
      router.replace('/dashboard');
    }
  }, [user, authLoading, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError('');
    setResetStatus('');

    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err: unknown) {
      setError(getFriendlyFirebaseError(err, 'No se pudo iniciar sesión. Intenta nuevamente.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordReset = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Ingresa tu correo electrónico arriba para enviarte el enlace de recuperación.');
      return;
    }
    if (sendingReset) return;
    setSendingReset(true);
    setError('');
    setResetStatus('');
    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      setResetStatus(
        'Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.'
      );
    } catch (err: unknown) {
      setError(
        getFriendlyFirebaseError(err, 'No se pudo enviar el correo de recuperación.')
      );
    } finally {
      setSendingReset(false);
    }
  };

  if (authLoading && !error && !authError) {
    return (
      <main
        role="status"
        aria-live="polite"
        className="min-h-dvh flex items-center justify-center bg-background"
      >
        <div className="animate-pulse flex flex-col items-center gap-4">
          <div className="w-12 h-12 bg-terracota rounded-full opacity-25" />
          <span className="text-muted font-medium">Cargando...</span>
        </div>
      </main>
    );
  }

  const displayedError = error || authError;

  return (
    <main
      id="main-content"
      className="min-h-dvh py-4 sm:py-6 px-4 flex items-center justify-center bg-background"
    >
      <div className="w-full max-w-md bg-white rounded-2xl sm:rounded-3xl p-6 sm:p-8 shadow-glass border border-border-card text-center my-auto">
        <Image
          src="/logo.png"
          className="w-20 sm:w-24 h-auto mx-auto mb-3 sm:mb-4"
          alt="Logo MÄKA Baby"
          width={96}
          height={96}
          priority
        />
        <h1 className="text-2xl sm:text-3xl font-bold text-main mb-1">Bienvenido</h1>
        <p className="text-xs sm:text-sm text-muted mb-4 sm:mb-6">
          Inicie sesión para acceder a su CRM
        </p>

        {displayedError && (
          <div
            role="alert"
            className="mb-4 p-3 bg-red-50 border border-red-200 text-danger rounded-xl text-xs sm:text-sm text-left"
          >
            {displayedError}
          </div>
        )}

        {resetStatus && (
          <div
            role="status"
            aria-live="polite"
            className="mb-4 p-3 bg-green-50 border border-green-200 text-green-800 rounded-xl text-xs sm:text-sm text-left"
          >
            {resetStatus}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3 sm:space-y-4 text-left">
          <div className="space-y-1">
            <label htmlFor="email" className="text-xs sm:text-sm font-semibold text-muted ml-1">
              Correo Electrónico
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              aria-invalid={Boolean(displayedError)}
              className="form-control py-2.5"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label
                htmlFor="password"
                className="text-xs sm:text-sm font-semibold text-muted ml-1"
              >
                Contraseña
              </label>
              <button
                type="button"
                disabled={sendingReset}
                onClick={handlePasswordReset}
                className="text-xs font-semibold text-terracota hover:underline py-1 px-1"
              >
                {sendingReset ? 'Enviando...' : '¿Olvidaste tu contraseña?'}
              </button>
            </div>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                aria-invalid={Boolean(displayedError)}
                className="form-control py-2.5 pr-12"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (e.target.value === '') {
                    setShowPassword(false);
                  }
                }}
                required
              />
              {password && (
                <button
                  type="button"
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center text-muted hover:text-terracota rounded-lg transition-colors"
                >
                  {showPassword ? (
                    <EyeOff size={18} aria-hidden="true" />
                  ) : (
                    <Eye size={18} aria-hidden="true" />
                  )}
                </button>
              )}
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary w-full justify-center mt-4 sm:mt-5 h-11 sm:h-12 text-sm sm:text-base"
            disabled={submitting}
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            {submitting ? 'Entrando...' : 'Entrar'}
          </button>
        </form>
      </div>
    </main>
  );
}
