"use client";

import { AlertTriangle } from 'lucide-react';

interface UnsavedChangesBarProps {
  onKeepEditing: () => void;
  onDiscard: () => void;
}

export function UnsavedChangesBar({ onKeepEditing, onDiscard }: UnsavedChangesBarProps) {
  return (
    <div
      role="alert"
      className="mb-3 p-3.5 bg-amber-50 border border-amber-300 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0"
    >
      <div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium text-amber-900">
        <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Tienes cambios sin guardar. ¿Deseas descartarlos?</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onKeepEditing}
          className="btn btn-ghost py-2 px-3.5 min-h-11 text-xs"
        >
          Seguir editando
        </button>
        <button
          type="button"
          onClick={onDiscard}
          className="btn bg-danger text-white hover:opacity-90 py-2 px-3.5 min-h-11 text-xs"
        >
          Descartar
        </button>
      </div>
    </div>
  );
}
