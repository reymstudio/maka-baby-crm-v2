"use client";

import { useEffect } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export default function ErrorPage({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error('Error capturado en frontera de ruta:', error);
  }, [error]);

  return (
    <div className="min-h-dvh flex items-center justify-center bg-background p-6">
      <div
        role="alert"
        className="glass-card max-w-md w-full p-8 text-center space-y-4"
      >
        <div className="w-12 h-12 rounded-2xl bg-red-50 text-danger flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" aria-hidden="true" />
        </div>
        <h2 className="text-2xl font-bold text-main">Algo salió mal</h2>
        <p className="text-sm text-muted leading-relaxed">
          Ocurrió un problema inesperado al cargar esta sección. Tus datos están seguros; intenta
          recargar la vista.
        </p>
        <button
          type="button"
          onClick={() => unstable_retry()}
          className="btn btn-primary mx-auto justify-center"
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          Reintentar
        </button>
      </div>
    </div>
  );
}
