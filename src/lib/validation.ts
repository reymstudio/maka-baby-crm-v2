import {
  APP_CONFIG,
  SALE_STATUS,
  USER_ROLES,
  VALID_SALE_STATUSES,
  VALID_USER_ROLES,
} from '@/config/app.config';
import type {
  Client,
  ClientSnapshot,
  CompanyProfile,
  Sale,
  SaleItem,
  SaleStatus,
  UserRole,
} from '@/types';

export const MAX_SAFE_PRICE = 1_000_000_000;
export const MAX_SALE_ITEMS = 100;

export function isValidUserRole(role: unknown): role is UserRole {
  return typeof role === 'string' && (VALID_USER_ROLES as readonly string[]).includes(role);
}

export function normalizeUserRole(role: unknown): UserRole {
  if (role === 'Invitado') return USER_ROLES.VISITA;
  if (isValidUserRole(role)) return role;
  return USER_ROLES.VISITA;
}

export function isValidSaleStatus(status: unknown): status is SaleStatus {
  return typeof status === 'string' && (VALID_SALE_STATUSES as readonly string[]).includes(status);
}

/**
 * Parsea un monto en COP evitando el bug x100 al pegar valores con decimales ("15000.00" -> 15000)
 * y soportando agrupadores de miles ("15.000" -> 15000, "15,000.00" -> 15000, "15.000,00" -> 15000).
 */
export function parsePriceInput(raw: string | number): number {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return 0;
    return Math.min(Math.round(raw), MAX_SAFE_PRICE);
  }

  const cleaned = String(raw)
    .replace(/[$\sA-Za-z]/g, '')
    .trim();

  if (!cleaned || cleaned.startsWith('-')) return 0;

  let parsedValue = 0;

  // Formato con coma decimal: "15.000,00" o "15000,50"
  if (/^[\d.]+,\d{1,2}$/.test(cleaned)) {
    const normalized = cleaned.replace(/\./g, '').replace(',', '.');
    parsedValue = Math.round(Number.parseFloat(normalized));
  }
  // Formato con coma de miles y punto decimal: "15,000.00"
  else if (/^[\d,]+\.\d{1,2}$/.test(cleaned) && cleaned.includes(',')) {
    const normalized = cleaned.replace(/,/g, '');
    parsedValue = Math.round(Number.parseFloat(normalized));
  }
  // Formato con punto decimal (1 o 2 decimales, distinto de miles .000 de 3 dígitos): "15000.00", "500.00", "150.5"
  else if (/^\d+\.\d{1,2}$/.test(cleaned)) {
    parsedValue = Math.round(Number.parseFloat(cleaned));
  } else {
    const digitsOnly = cleaned.replace(/\D/g, '');
    if (!digitsOnly) return 0;
    parsedValue = Number.parseInt(digitsOnly, 10);
  }

  if (!Number.isFinite(parsedValue) || parsedValue <= 0) return 0;
  return Math.min(parsedValue, MAX_SAFE_PRICE);
}

export function isValidLocalDateString(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d || y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) {
    return false;
  }
  const probe = new Date(y, m - 1, d);
  return (
    probe.getFullYear() === y &&
    probe.getMonth() === m - 1 &&
    probe.getDate() === d
  );
}

export function validatePasswordPolicy(password: string): string | null {
  if (password.length < APP_CONFIG.passwordMinLength) {
    return `La contraseña debe tener al menos ${APP_CONFIG.passwordMinLength} caracteres.`;
  }
  if (password.length > 128) {
    return 'La contraseña no puede superar los 128 caracteres.';
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'La contraseña debe incluir al menos una letra y un número.';
  }
  return null;
}

function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/\s+/g, ' ').slice(0, maxLength);
}

export function sanitizeClientSnapshot(raw: unknown): ClientSnapshot | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const data = raw as Record<string, unknown>;
  const name = sanitizeText(data.name, 140);
  if (!name) return undefined;

  return {
    name,
    commercialName: sanitizeText(data.commercialName, 160) || undefined,
    phone: sanitizeText(data.phone, 30) || undefined,
    email: sanitizeText(data.email, 160).toLowerCase() || undefined,
    address: sanitizeText(data.address, 220) || undefined,
    complemento: sanitizeText(data.complemento, 140) || undefined,
    barrio: sanitizeText(data.barrio, 120) || undefined,
    ciudad: sanitizeText(data.ciudad, 100) || undefined,
    departamento: sanitizeText(data.departamento, 100) || undefined,
    nit: sanitizeText(data.nit, 40) || undefined,
  };
}

export function validateClientInput(
  input: Omit<Client, 'id'>
): { ok: true; data: Omit<Client, 'id'> } | { ok: false; error: string } {
  const name = sanitizeText(input.name, 140);
  const commercialName = sanitizeText(input.commercialName, 160);
  const phone = sanitizeText(input.phone, 30);
  const phoneDigits = phone.replace(/\D/g, '');
  const email = sanitizeText(input.email, 160).toLowerCase();
  const address = sanitizeText(input.address, 220);
  const complemento = sanitizeText(input.complemento, 140);
  const barrio = sanitizeText(input.barrio, 120);
  const ciudad = sanitizeText(input.ciudad, 100);
  const departamento = sanitizeText(input.departamento, 100);
  const nit = sanitizeText(input.nit, 40);

  if (name.length < 2) {
    return { ok: false, error: 'El nombre de contacto es obligatorio (mínimo 2 caracteres).' };
  }
  if (phoneDigits.length < 7 || phoneDigits.length > 15) {
    return { ok: false, error: 'Ingresa un número de teléfono válido (7 a 15 dígitos).' };
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'El formato del correo electrónico no es válido.' };
  }

  return {
    ok: true,
    data: {
      name,
      commercialName: commercialName || undefined,
      phone,
      email: email || undefined,
      address: address || undefined,
      complemento: complemento || undefined,
      barrio: barrio || undefined,
      ciudad: ciudad || undefined,
      departamento: departamento || undefined,
      nit: nit || undefined,
      archived: Boolean(input.archived),
      createdAt: input.createdAt || new Date().toISOString(),
    },
  };
}

export type ValidatedSaleInput = Omit<Sale, 'id' | 'saleNumber' | 'date'>;

export function validateSaleInput(
  input: Partial<ValidatedSaleInput> & { clientId?: string; items?: Array<Partial<SaleItem>> }
): { ok: true; data: ValidatedSaleInput } | { ok: false; error: string } {
  const clientId = sanitizeText(input.clientId, 128);
  if (!clientId) {
    return { ok: false, error: 'Por favor selecciona un cliente válido.' };
  }

  if (!Array.isArray(input.items) || input.items.length === 0) {
    return { ok: false, error: 'La venta debe incluir al menos un producto.' };
  }
  if (input.items.length > MAX_SALE_ITEMS) {
    return { ok: false, error: `La venta no puede superar ${MAX_SALE_ITEMS} productos.` };
  }

  const sanitizedItems: SaleItem[] = [];
  for (let i = 0; i < input.items.length; i += 1) {
    const rawItem = input.items[i];
    const description = sanitizeText(rawItem?.description, 240);
    const quantity = Number(rawItem?.quantity);
    const price = typeof rawItem?.price === 'number' ? Math.round(rawItem.price) : parsePriceInput(String(rawItem?.price ?? ''));

    if (!description) {
      return { ok: false, error: `El producto #${i + 1} requiere una descripción.` };
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100_000) {
      return { ok: false, error: `La cantidad del producto "${description}" debe ser un entero mayor o igual a 1.` };
    }
    if (!Number.isFinite(price) || price <= 0 || price > MAX_SAFE_PRICE) {
      return { ok: false, error: `El precio unitario de "${description}" debe ser mayor a $0.` };
    }

    sanitizedItems.push({
      id: sanitizeText(rawItem?.id, 64) || String(i),
      description,
      quantity,
      price,
    });
  }

  const subtotal = sanitizedItems.reduce((sum, item) => sum + item.quantity * item.price, 0);
  const rawDiscount = Number(input.discount ?? 0);
  if (!Number.isFinite(rawDiscount) || rawDiscount < 0) {
    return { ok: false, error: 'El descuento no puede ser negativo.' };
  }
  const discount = Math.round(rawDiscount);
  if (discount > subtotal) {
    return { ok: false, error: 'El descuento no puede superar el subtotal de la venta.' };
  }

  const grandTotal = subtotal - discount;
  if (grandTotal <= 0) {
    return { ok: false, error: 'El total final de la venta debe ser mayor a $0.' };
  }

  const status: SaleStatus = isValidSaleStatus(input.status)
    ? input.status
    : input.paid
      ? SALE_STATUS.PAGADO
      : SALE_STATUS.PENDIENTE;

  const paid = status === SALE_STATUS.PAGADO;

  let paymentDate: string | null = null;
  if (paid) {
    const rawPaymentDate = typeof input.paymentDate === 'string' ? input.paymentDate.trim() : '';
    const normalizedDate = rawPaymentDate.includes('T')
      ? rawPaymentDate.slice(0, 10)
      : rawPaymentDate;
    if (!isValidLocalDateString(normalizedDate)) {
      return { ok: false, error: 'Debes indicar una fecha de pago válida (AAAA-MM-DD).' };
    }
    paymentDate = normalizedDate;
  }

  const notes = sanitizeText(input.notes, 1000);
  const clientName = sanitizeText(input.clientName, 160);
  const clientSnapshot = sanitizeClientSnapshot(input.clientSnapshot);

  return {
    ok: true,
    data: {
      clientId,
      clientName: clientName || undefined,
      clientSnapshot,
      items: sanitizedItems,
      subtotal,
      discount,
      grandTotal,
      status,
      paid,
      paymentDate,
      notes: notes || undefined,
    },
  };
}

export function validateCompanyProfile(
  input: Partial<CompanyProfile>
): { ok: true; data: CompanyProfile } | { ok: false; error: string } {
  const senderName = sanitizeText(input.senderName, 140);
  const addressLine1 = sanitizeText(input.addressLine1, 200);
  const addressLine2 = sanitizeText(input.addressLine2, 160);
  const city = sanitizeText(input.city, 100);
  const phone = sanitizeText(input.phone, 30);

  if (senderName.length < 2) {
    return { ok: false, error: 'El nombre del remitente es obligatorio.' };
  }
  if (addressLine1.length < 3) {
    return { ok: false, error: 'La dirección principal del remitente es obligatoria.' };
  }
  if (city.length < 2) {
    return { ok: false, error: 'La ciudad del remitente es obligatoria.' };
  }
  if (phone.replace(/\D/g, '').length < 7) {
    return { ok: false, error: 'El teléfono del remitente no es válido.' };
  }

  return {
    ok: true,
    data: {
      senderName,
      addressLine1,
      addressLine2: addressLine2 || undefined,
      city,
      phone,
      updatedAt: new Date().toISOString(),
    },
  };
}
