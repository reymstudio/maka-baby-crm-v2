import {
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  getDocs,
  query,
  orderBy,
  where,
  limit,
  runTransaction,
} from 'firebase/firestore';
import { APP_CONFIG, SALE_STATUS } from '@/config/app.config';
import type {
  Client,
  ClientSnapshot,
  CompanyProfile,
  Sale,
  SaleItem,
  User,
} from '@/types';
import {
  isValidSaleStatus,
  isValidUserRole,
  normalizeUserRole,
  validateClientInput,
  validateCompanyProfile,
  validateSaleInput,
  type ValidatedSaleInput,
} from '@/lib/validation';
import { coerceNonStringDate } from '@/lib/utils';

// ==================== NORMALIZADORES PUROS ====================

/**
 * Convierte fechas provenientes de Firestore a ISO string válido.
 * Si el valor es nulo o corrupto, retorna '' en vez de la fecha actual para no distorsionar KPIs.
 */
export function normalizeFirestoreDate(dateVal: unknown): string {
  if (!dateVal) return '';

  if (typeof dateVal === 'string') {
    const trimmed = dateVal.trim();
    if (!trimmed) return '';
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? '' : trimmed;
  }

  const parsed = coerceNonStringDate(dateVal);
  return parsed ? parsed.toISOString() : '';
}

export function normalizeClient(id: string, raw: Record<string, unknown> | undefined): Client {
  const data = raw ?? {};
  return {
    id,
    name: typeof data.name === 'string' ? data.name : '',
    commercialName: typeof data.commercialName === 'string' ? data.commercialName : undefined,
    phone: typeof data.phone === 'string' ? data.phone : '',
    email: typeof data.email === 'string' ? data.email : undefined,
    address: typeof data.address === 'string' ? data.address : undefined,
    complemento: typeof data.complemento === 'string' ? data.complemento : undefined,
    barrio: typeof data.barrio === 'string' ? data.barrio : undefined,
    ciudad: typeof data.ciudad === 'string' ? data.ciudad : undefined,
    departamento: typeof data.departamento === 'string' ? data.departamento : undefined,
    nit: typeof data.nit === 'string' ? data.nit : undefined,
    archived: data.archived === true,
    archivedAt: typeof data.archivedAt === 'string' ? data.archivedAt : undefined,
    createdAt: normalizeFirestoreDate(data.createdAt),
  };
}

export function normalizeSaleItem(raw: unknown, fallbackIndex: number): SaleItem {
  const item = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const quantity = Number(item.quantity);
  const price = Number(item.price);
  return {
    id: typeof item.id === 'string' && item.id ? item.id : String(fallbackIndex),
    description: typeof item.description === 'string' ? item.description : '',
    quantity: Number.isFinite(quantity) && quantity >= 0 ? quantity : 0,
    price: Number.isFinite(price) && price >= 0 ? price : 0,
  };
}

export function normalizeSale(id: string, raw: Record<string, unknown> | undefined): Sale {
  const data = raw ?? {};
  const items = Array.isArray(data.items)
    ? data.items.map((item, idx) => normalizeSaleItem(item, idx))
    : [];

  const computedSubtotal = items.reduce((acc, i) => acc + i.quantity * i.price, 0);
  const subtotal =
    typeof data.subtotal === 'number' && Number.isFinite(data.subtotal)
      ? data.subtotal
      : computedSubtotal;
  const discount =
    typeof data.discount === 'number' && Number.isFinite(data.discount) && data.discount >= 0
      ? data.discount
      : 0;
  const grandTotal =
    typeof data.grandTotal === 'number' && Number.isFinite(data.grandTotal)
      ? data.grandTotal
      : Math.max(0, subtotal - discount);

  const rawStatus = data.status;
  const paidFlag = data.paid === true;
  const status = isValidSaleStatus(rawStatus)
    ? rawStatus
    : paidFlag
      ? SALE_STATUS.PAGADO
      : SALE_STATUS.PENDIENTE;

  const paid = status === SALE_STATUS.PAGADO;
  const paymentDate =
    paid && typeof data.paymentDate === 'string' && data.paymentDate.trim()
      ? data.paymentDate.trim()
      : null;

  const snapRaw =
    typeof data.clientSnapshot === 'object' && data.clientSnapshot !== null
      ? (data.clientSnapshot as Record<string, unknown>)
      : null;

  const clientSnapshot: ClientSnapshot | undefined = snapRaw
    ? {
        name: typeof snapRaw.name === 'string' ? snapRaw.name : '',
        commercialName:
          typeof snapRaw.commercialName === 'string' ? snapRaw.commercialName : undefined,
        phone: typeof snapRaw.phone === 'string' ? snapRaw.phone : undefined,
        email: typeof snapRaw.email === 'string' ? snapRaw.email : undefined,
        address: typeof snapRaw.address === 'string' ? snapRaw.address : undefined,
        complemento:
          typeof snapRaw.complemento === 'string' ? snapRaw.complemento : undefined,
        barrio: typeof snapRaw.barrio === 'string' ? snapRaw.barrio : undefined,
        ciudad: typeof snapRaw.ciudad === 'string' ? snapRaw.ciudad : undefined,
        departamento:
          typeof snapRaw.departamento === 'string' ? snapRaw.departamento : undefined,
        nit: typeof snapRaw.nit === 'string' ? snapRaw.nit : undefined,
      }
    : undefined;

  return {
    id,
    saleNumber: typeof data.saleNumber === 'string' ? data.saleNumber : '',
    clientId: typeof data.clientId === 'string' ? data.clientId : '',
    clientName: typeof data.clientName === 'string' ? data.clientName : undefined,
    clientSnapshot,
    items,
    subtotal,
    discount,
    grandTotal,
    date: normalizeFirestoreDate(data.date),
    paid,
    paymentDate,
    status,
    notes: typeof data.notes === 'string' ? data.notes : undefined,
  };
}

export function normalizeUser(id: string, raw: Record<string, unknown> | undefined): User {
  const data = raw ?? {};
  const uid = typeof data.uid === 'string' && data.uid ? data.uid : id;
  return {
    id,
    uid,
    name: typeof data.name === 'string' && data.name.trim() ? data.name.trim() : 'Usuario',
    email: typeof data.email === 'string' ? data.email : '',
    role: normalizeUserRole(data.role),
    disabled: data.disabled === true,
    createdAt: normalizeFirestoreDate(data.createdAt) || undefined,
    updatedAt: normalizeFirestoreDate(data.updatedAt) || undefined,
  };
}

export function buildClientSnapshot(client: Client | undefined, fallbackName?: string): ClientSnapshot {
  if (!client) {
    return { name: fallbackName || 'Cliente' };
  }
  return {
    name: client.name,
    commercialName: client.commercialName,
    phone: client.phone,
    email: client.email,
    address: client.address,
    complemento: client.complemento,
    barrio: client.barrio,
    ciudad: client.ciudad,
    departamento: client.departamento,
    nit: client.nit,
  };
}

export function extractMaxSaleSeqForYear(saleNumbers: string[], year: number): number {
  const prefix = `${year}-`;
  let maxSeq = 0;
  for (const num of saleNumbers) {
    if (typeof num === 'string' && num.startsWith(prefix)) {
      const seqPart = Number.parseInt(num.slice(prefix.length), 10);
      if (Number.isInteger(seqPart) && seqPart > maxSeq) {
        maxSeq = seqPart;
      }
    }
  }
  return maxSeq;
}

export function computeNextSaleSequence(
  currentCounterSeq: number | null,
  existingSaleNumbers: string[],
  year: number
): { nextSeq: number; saleNumber: string } {
  const maxExisting = extractMaxSaleSeqForYear(existingSaleNumbers, year);
  const baseSeq =
    typeof currentCounterSeq === 'number' && Number.isInteger(currentCounterSeq) && currentCounterSeq >= maxExisting
      ? currentCounterSeq
      : maxExisting;
  const nextSeq = baseSeq + 1;
  return {
    nextSeq,
    saleNumber: `${year}-${String(nextSeq).padStart(3, '0')}`,
  };
}

// ==================== SERVICIOS FIRESTORE ====================

async function getDb() {
  const mod = await import('@/lib/firebase');
  return mod.db;
}

export const clientService = {
  getAll: async (maxResults: number = APP_CONFIG.pageSize) => {
    const db = await getDb();
    const q = query(collection(db, 'clients'), orderBy('name', 'asc'), limit(maxResults));
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((snap) => normalizeClient(snap.id, snap.data()))
      .filter((c) => !c.archived);
  },

  getById: async (id: string) => {
    const db = await getDb();
    const snap = await getDoc(doc(db, 'clients', id));
    return snap.exists() ? normalizeClient(snap.id, snap.data()) : null;
  },

  create: async (data: Omit<Client, 'id'>) => {
    const validated = validateClientInput(data);
    if (!validated.ok) {
      throw new Error(validated.error);
    }
    const db = await getDb();
    const docRef = await addDoc(collection(db, 'clients'), validated.data);
    return docRef.id;
  },

  update: async (id: string, data: Partial<Client>) => {
    const db = await getDb();
    const existingSnap = await getDoc(doc(db, 'clients', id));
    if (!existingSnap.exists()) {
      throw new Error('El cliente que intentas actualizar ya no existe.');
    }
    const current = normalizeClient(id, existingSnap.data());

    const validated = validateClientInput({
      ...current,
      ...data,
      createdAt: current.createdAt || new Date().toISOString(),
    });
    if (!validated.ok) {
      throw new Error(validated.error);
    }
    await updateDoc(doc(db, 'clients', id), validated.data);
  },

  deleteSafe: async (id: string): Promise<{ mode: 'archived' | 'deleted' }> => {
    const db = await getDb();
    const linkedSalesQuery = query(
      collection(db, 'sales'),
      where('clientId', '==', id),
      limit(1)
    );
    const linkedSalesSnap = await getDocs(linkedSalesQuery);
    if (!linkedSalesSnap.empty) {
      await updateDoc(doc(db, 'clients', id), {
        archived: true,
        archivedAt: new Date().toISOString(),
      });
      return { mode: 'archived' };
    }
    await deleteDoc(doc(db, 'clients', id));
    return { mode: 'deleted' };
  },
};

export const saleService = {
  getAll: async (maxResults: number = APP_CONFIG.pageSize) => {
    const db = await getDb();
    const q = query(collection(db, 'sales'), orderBy('date', 'desc'), limit(maxResults));
    const snapshot = await getDocs(q);
    return snapshot.docs.map((snap) => normalizeSale(snap.id, snap.data()));
  },

  getById: async (id: string) => {
    const db = await getDb();
    const snap = await getDoc(doc(db, 'sales', id));
    return snap.exists() ? normalizeSale(snap.id, snap.data()) : null;
  },

  createAtomic: async (
    input: ValidatedSaleInput,
    options?: { existingSaleNumbers?: string[]; client?: Client; year?: number }
  ): Promise<{ id: string; saleNumber: string }> => {
    const validated = validateSaleInput(input);
    if (!validated.ok) {
      throw new Error(validated.error);
    }

    const db = await getDb();
    const now = new Date();
    const bogotaYear = Number(
      new Intl.DateTimeFormat('en-CA', {
        timeZone: APP_CONFIG.businessTimeZone,
        year: 'numeric',
      }).format(now)
    );
    const year = options?.year ?? bogotaYear;
    const counterRef = doc(db, 'counters', `sales_${year}`);
    const newSaleRef = doc(collection(db, 'sales'));

    const clientSnapshot =
      validated.data.clientSnapshot ??
      buildClientSnapshot(options?.client, validated.data.clientName);

    const saleNumber = await runTransaction(db, async (transaction) => {
      const counterSnap = await transaction.get(counterRef);
      const rawCounterSeq = counterSnap.exists() ? counterSnap.data()?.lastSeq : null;
      if (counterSnap.exists() && (typeof rawCounterSeq !== 'number' || !Number.isInteger(rawCounterSeq))) {
        throw new Error(
          `El contador de folios del año ${year} tiene un formato inválido. Contacta al administrador.`
        );
      }
      const currentSeq = typeof rawCounterSeq === 'number' ? rawCounterSeq : null;

      const { nextSeq, saleNumber: nextSaleNumber } = computeNextSaleSequence(
        currentSeq,
        currentSeq === null ? (options?.existingSaleNumbers ?? []) : [],
        year
      );

      if (counterSnap.exists() && currentSeq !== null) {
        transaction.update(counterRef, {
          lastSeq: nextSeq,
          updatedAt: now.toISOString(),
        });
      } else {
        transaction.set(counterRef, {
          year,
          lastSeq: nextSeq,
          updatedAt: now.toISOString(),
        });
      }

      transaction.set(newSaleRef, {
        ...validated.data,
        clientName: options?.client?.name || validated.data.clientName || 'Cliente',
        clientSnapshot,
        saleNumber: nextSaleNumber,
        date: now.toISOString(),
      });

      return nextSaleNumber;
    });

    return { id: newSaleRef.id, saleNumber };
  },

  update: async (id: string, data: Partial<Sale>) => {
    const db = await getDb();
    const saleRef = doc(db, 'sales', id);
    const currentSnap = await getDoc(saleRef);
    if (!currentSnap.exists()) {
      throw new Error('La venta que intentas actualizar ya no existe.');
    }
    const current = normalizeSale(id, currentSnap.data());
    const clientChanged =
      typeof data.clientId === 'string' &&
      data.clientId.trim() !== '' &&
      data.clientId.trim() !== current.clientId;

    let nextClientSnapshot = data.clientSnapshot ?? current.clientSnapshot;
    let nextClientName = data.clientName ?? current.clientName;

    if (clientChanged && !data.clientSnapshot) {
      const targetClientSnap = await getDoc(doc(db, 'clients', data.clientId!.trim()));
      const targetClient = targetClientSnap.exists()
        ? normalizeClient(targetClientSnap.id, targetClientSnap.data())
        : undefined;
      nextClientSnapshot = buildClientSnapshot(targetClient, data.clientName || current.clientName);
      nextClientName = targetClient?.name || data.clientName || 'Cliente';
    }

    const merged = {
      ...current,
      ...data,
      clientName: nextClientName,
      clientSnapshot: nextClientSnapshot,
    };

    const validated = validateSaleInput(merged);
    if (!validated.ok) {
      throw new Error(validated.error);
    }

    await updateDoc(saleRef, validated.data);
  },

  delete: async (id: string) => {
    const db = await getDb();
    await deleteDoc(doc(db, 'sales', id));
  },
};

export const userService = {
  getAll: async (maxResults = 200) => {
    const db = await getDb();
    const snapshot = await getDocs(query(collection(db, 'users'), limit(maxResults)));
    return snapshot.docs
      .map((snap) => normalizeUser(snap.id, snap.data()))
      .filter((u) => !u.disabled);
  },

  getById: async (uid: string) => {
    const db = await getDb();
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? normalizeUser(snap.id, snap.data()) : null;
  },

  create: async (uid: string, data: Omit<User, 'id' | 'uid'>) => {
    if (!isValidUserRole(data.role)) {
      throw new Error('El rol de usuario especificado no es válido.');
    }
    const db = await getDb();
    await setDoc(doc(db, 'users', uid), {
      uid,
      name: data.name.trim(),
      email: data.email.trim().toLowerCase(),
      role: data.role,
      disabled: false,
      createdAt: data.createdAt || new Date().toISOString(),
    });
  },

  update: async (uid: string, data: Partial<Pick<User, 'name' | 'role'>>) => {
    const db = await getDb();
    const payload: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };
    if (typeof data.name === 'string' && data.name.trim()) {
      payload.name = data.name.trim().slice(0, 120);
    }
    if (data.role !== undefined) {
      payload.role = normalizeUserRole(data.role);
    }
    await updateDoc(doc(db, 'users', uid), payload);
  },

  revoke: async (uid: string) => {
    const db = await getDb();
    await updateDoc(doc(db, 'users', uid), {
      disabled: true,
      updatedAt: new Date().toISOString(),
    });
  },
};

export const settingsService = {
  getCompanyProfile: async (): Promise<CompanyProfile | null> => {
    const db = await getDb();
    const snap = await getDoc(doc(db, 'settings', 'companyProfile'));
    if (!snap.exists()) return null;
    const raw = snap.data();
    return {
      senderName: typeof raw.senderName === 'string' ? raw.senderName : APP_CONFIG.name,
      addressLine1: typeof raw.addressLine1 === 'string' ? raw.addressLine1 : '',
      addressLine2: typeof raw.addressLine2 === 'string' ? raw.addressLine2 : undefined,
      city: typeof raw.city === 'string' ? raw.city : 'Bogotá D.C.',
      phone: typeof raw.phone === 'string' ? raw.phone : '',
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
    };
  },

  saveCompanyProfile: async (profile: Partial<CompanyProfile>): Promise<CompanyProfile> => {
    const validated = validateCompanyProfile(profile);
    if (!validated.ok) {
      throw new Error(validated.error);
    }
    const db = await getDb();
    await setDoc(doc(db, 'settings', 'companyProfile'), validated.data, { merge: true });
    return validated.data;
  },
};
