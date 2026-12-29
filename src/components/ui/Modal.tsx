"use client";

import React, { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

const INITIAL_FOCUS_SELECTOR = [
  '[data-autofocus]',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
].join(',');

export interface ModalProps {
  /** Se invoca al pulsar Escape o hacer clic en el fondo. El llamador decide si cierra (p. ej. no cerrar mientras guarda). */
  onClose: () => void;
  /** id del encabezado que da nombre accesible al diálogo. */
  labelledBy: string;
  describedBy?: string;
  /** Clases del panel blanco del diálogo. */
  className?: string;
  /** Clases extra del fondo/overlay. */
  overlayClassName?: string;
  children: React.ReactNode;
}

function getFocusable(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.getClientRects().length > 0
  );
}

/**
 * Diálogo modal accesible (WCAG 2.1): role="dialog", aria-modal, cierre con Escape,
 * trampa de foco con Tab/Shift+Tab, foco inicial en el primer campo, bloqueo de scroll
 * del body y restauración del foco al elemento que abrió el diálogo.
 * Se monta/desmonta de forma condicional desde el componente padre.
 */
export function Modal({
  onClose,
  labelledBy,
  describedBy,
  className,
  overlayClassName,
  children,
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const initial =
      panel.querySelector<HTMLElement>(INITIAL_FOCUS_SELECTOR) ?? getFocusable(panel)[0] ?? panel;
    initial.focus();

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;

      const items = getFocusable(panel);
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) {
        e.preventDefault();
        panel.focus();
        return;
      }

      const active = document.activeElement;
      const outside = !panel.contains(active);
      if (e.shiftKey && (active === first || outside)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || outside)) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus();
      }
    };
  }, []);

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/30 backdrop-blur-sm animate-[modal-fade-in_150ms_ease-out] print:hidden',
        overlayClassName
      )}
      onClick={() => onCloseRef.current()}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
        className={cn(
          'bg-white shadow-2xl w-full animate-[modal-scale-in_180ms_cubic-bezier(0.16,1,0.3,1)] focus-visible:outline-none',
          className
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}
