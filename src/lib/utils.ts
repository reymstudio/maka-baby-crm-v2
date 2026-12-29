import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { APP_CONFIG } from '@/config/app.config';

const BUSINESS_TZ = APP_CONFIG.businessTimeZone;

const currencyFormatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const mediumDateFormatter = new Intl.DateTimeFormat('es-CO', {
  dateStyle: 'medium',
  timeZone: BUSINESS_TZ,
});

const bogotaPartsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: BUSINESS_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export const MONTH_NAMES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  return currencyFormatter.format(safeAmount).replace(/\s/g, '');
}

/**
 * Convierte valores Date, número (epoch ms), Firestore Timestamp (`toDate()`) u objeto `{ seconds }` a `Date`.
 * Retorna `null` para cadenas (cada llamador decide cómo anclar fechas YYYY-MM-DD) o valores inválidos.
 */
export function coerceNonStringDate(value: unknown): Date | null {
  if (!value) return null;
  let date: Date | null = null;

  try {
    if (value instanceof Date) {
      date = value;
    } else if (typeof value === 'number') {
      date = new Date(value);
    } else if (typeof value === 'object' && value !== null) {
      if (
        'toDate' in value &&
        typeof (value as { toDate: unknown }).toDate === 'function'
      ) {
        date = (value as { toDate: () => Date }).toDate();
      } else if (
        'seconds' in value &&
        typeof (value as { seconds: unknown }).seconds === 'number'
      ) {
        date = new Date((value as { seconds: number }).seconds * 1000);
      }
    }
  } catch {
    return null;
  }

  if (!date || Number.isNaN(date.getTime())) {
    return null;
  }

  return date;
}

/**
 * Parsea de forma segura cualquier fecha (Date, ISO string, YYYY-MM-DD, Timestamp de Firestore u objeto {seconds}).
 * Las cadenas YYYY-MM-DD puras se anclan al mediodía de Bogotá (-05:00) para evitar cambios de día por UTC.
 */
export function parseDateValue(value: unknown): Date | null {
  if (!value) return null;

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
      ? new Date(`${trimmed}T12:00:00-05:00`)
      : new Date(trimmed);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  return coerceNonStringDate(value);
}

export function isValidDate(date: Date | null | undefined): date is Date {
  return date instanceof Date && !Number.isNaN(date.getTime());
}

function extractBogotaDateParts(
  date: Date
): { year: number; month: number; day: number } | null {
  if (!isValidDate(date)) return null;
  const parts = bogotaPartsFormatter.formatToParts(date);
  const yearStr = parts.find((p) => p.type === 'year')?.value;
  const monthStr = parts.find((p) => p.type === 'month')?.value;
  const dayStr = parts.find((p) => p.type === 'day')?.value;
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  if (!year || !month || !day) return null;
  return { year, month, day };
}

/**
 * Devuelve la fecha actual (o de `referenceDate`) en formato YYYY-MM-DD en zona horaria America/Bogota.
 */
export function getBogotaTodayYMD(referenceDate: Date = new Date()): string {
  const parts = extractBogotaDateParts(referenceDate);
  if (!parts) return '1970-01-01';
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
}

export function getBogotaYearMonth(
  value: unknown
): { year: number; monthIndex: number; monthKey: string } | null {
  const parsed = parseDateValue(value);
  if (!parsed) return null;
  const parts = extractBogotaDateParts(parsed);
  if (!parts) return null;
  const monthIndex = parts.month - 1;
  return {
    year: parts.year,
    monthIndex,
    monthKey: `${parts.year}-${String(parts.month).padStart(2, '0')}`,
  };
}

export function getMonthKey(dateInput: unknown): string {
  return getBogotaYearMonth(dateInput)?.monthKey ?? '0000-00';
}

export function formatMonthKeyLabel(monthKey: string): string {
  const [year, month] = monthKey.split('-');
  const monthIdx = Number(month) - 1;
  const label = MONTH_NAMES_ES[monthIdx];
  if (!year || !label) return 'Sin fecha';
  return `${label} ${year}`;
}

export function formatDate(value: unknown): string {
  const date = parseDateValue(value);
  if (!date) return 'Sin fecha';
  return mediumDateFormatter.format(date);
}

/**
 * Formato corto D/M/YYYY consistente con la zona horaria America/Bogota para impresión de facturas.
 */
export function formatDateSimple(value: unknown): string {
  const date = parseDateValue(value);
  if (!date) return 'Sin fecha';
  const parts = extractBogotaDateParts(date);
  if (!parts) return 'Sin fecha';
  return `${parts.day}/${parts.month}/${parts.year}`;
}
