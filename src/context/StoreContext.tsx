"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { APP_CONFIG, USER_ROLES } from '@/config/app.config';
import { useAuth } from '@/context/AuthContext';
import type { Client, CompanyProfile, Sale, User } from '@/types';
import {
  clientService,
  normalizeClient,
  normalizeSale,
  normalizeUser,
  saleService,
  settingsService,
} from '@/services/firebase.service';
import { getFriendlyFirebaseError } from '@/lib/firebase-errors';
import type { ValidatedSaleInput } from '@/lib/validation';

export interface StoreContextValue {
  clients: Client[];
  clientMap: Map<string, Client>;
  sales: Sale[];
  users: User[];
  companyProfile: CompanyProfile | null;
  loading: boolean;
  error: string | null;
  isSalesTruncated: boolean;
  isClientsTruncated: boolean;
  retryStore: () => void;
  addClient: (client: Omit<Client, 'id'>) => Promise<void>;
  updateClient: (id: string, client: Partial<Client>) => Promise<void>;
  deleteClient: (id: string) => Promise<{ mode: 'archived' | 'deleted' }>;
  addSale: (sale: ValidatedSaleInput) => Promise<{ id: string; saleNumber: string }>;
  updateSale: (id: string, sale: Partial<Sale>) => Promise<void>;
  deleteSale: (id: string) => Promise<void>;
  saveCompanyProfile: (profile: Partial<CompanyProfile>) => Promise<CompanyProfile>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const CLIENTS_QUERY_LIMIT = APP_CONFIG.pageSize * 3;
const SALES_QUERY_LIMIT = APP_CONFIG.pageSize * 5;
const USERS_QUERY_LIMIT = 200;

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [clientsState, setClientsState] = useState<{ key: string; data: Client[] } | null>(null);
  const [salesState, setSalesState] = useState<{ key: string; data: Sale[] } | null>(null);
  const [usersState, setUsersState] = useState<{ key: string; data: User[] } | null>(null);
  const [profileState, setProfileState] = useState<{
    key: string;
    data: CompanyProfile | null;
  } | null>(null);
  const [errorState, setErrorState] = useState<{ key: string; message: string } | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const isSuperAdmin = user?.role === USER_ROLES.SUPER_ADMIN;
  const userUid = user?.uid ?? null;
  const subKey = userUid ? `${userUid}:${isSuperAdmin ? 'sa' : 'std'}:${retryTick}` : null;

  const retryStore = useCallback(() => {
    setRetryTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (!subKey) return;
    const key = subKey;
    let cancelled = false;

    const clearErrorForKey = () => {
      setErrorState((prev) => (prev && prev.key === key ? null : prev));
    };

    const clientsQuery = query(
      collection(db, 'clients'),
      orderBy('name', 'asc'),
      limit(CLIENTS_QUERY_LIMIT)
    );
    const salesQuery = query(
      collection(db, 'sales'),
      orderBy('date', 'desc'),
      limit(SALES_QUERY_LIMIT)
    );

    const unsubClients = onSnapshot(
      clientsQuery,
      (snapshot) => {
        clearErrorForKey();
        setClientsState({
          key,
          data: snapshot.docs.map((snap) => normalizeClient(snap.id, snap.data())),
        });
      },
      (err) => {
        setErrorState({
          key,
          message: getFriendlyFirebaseError(err, 'No se pudieron cargar los clientes.'),
        });
        setClientsState((prev) => ({
          key,
          data: prev && prev.key === key ? prev.data : [],
        }));
      }
    );

    const unsubSales = onSnapshot(
      salesQuery,
      (snapshot) => {
        clearErrorForKey();
        setSalesState({
          key,
          data: snapshot.docs.map((snap) => normalizeSale(snap.id, snap.data())),
        });
      },
      (err) => {
        setErrorState({
          key,
          message: getFriendlyFirebaseError(err, 'No se pudieron cargar las ventas.'),
        });
        setSalesState((prev) => ({
          key,
          data: prev && prev.key === key ? prev.data : [],
        }));
      }
    );

    let unsubUsers: (() => void) | null = null;
    if (isSuperAdmin) {
      const usersQuery = query(collection(db, 'users'), limit(USERS_QUERY_LIMIT));
      unsubUsers = onSnapshot(
        usersQuery,
        (snapshot) => {
          clearErrorForKey();
          setUsersState({
            key,
            data: snapshot.docs
              .map((snap) => normalizeUser(snap.id, snap.data()))
              .filter((u) => !u.disabled),
          });
        },
        (err) => {
          setErrorState({
            key,
            message: getFriendlyFirebaseError(err, 'No se pudo cargar la lista de usuarios.'),
          });
          setUsersState((prev) => ({
            key,
            data: prev && prev.key === key ? prev.data : [],
          }));
        }
      );
    }

    void settingsService
      .getCompanyProfile()
      .then((profile) => {
        if (!cancelled) setProfileState({ key, data: profile });
      })
      .catch(() => {
        // Perfil de remitente opcional
        if (!cancelled) setProfileState({ key, data: null });
      });

    return () => {
      cancelled = true;
      unsubClients();
      unsubSales();
      if (unsubUsers) unsubUsers();
    };
  }, [subKey, isSuperAdmin]);

  // Datos derivados: acotados estrictamente a subKey para nunca filtrar datos de otra sesión
  const allClients = useMemo(
    () => (subKey && clientsState?.key === subKey ? clientsState.data : []),
    [subKey, clientsState]
  );
  const sales = useMemo(
    () => (subKey && salesState?.key === subKey ? salesState.data : []),
    [subKey, salesState]
  );
  const users = useMemo(
    () => (subKey && isSuperAdmin && usersState?.key === subKey ? usersState.data : []),
    [subKey, isSuperAdmin, usersState]
  );
  const [companyProfileOverride, setCompanyProfileOverride] = useState<{
    key: string | null;
    data: CompanyProfile;
  } | null>(null);
  const companyProfile: CompanyProfile | null =
    companyProfileOverride && companyProfileOverride.key === subKey
      ? companyProfileOverride.data
      : subKey && profileState?.key === subKey
        ? profileState.data
        : null;

  const isSalesTruncated = sales.length >= SALES_QUERY_LIMIT;
  const isClientsTruncated = allClients.length >= CLIENTS_QUERY_LIMIT;

  const loadingClients = subKey !== null && clientsState?.key !== subKey;
  const loadingSales = subKey !== null && salesState?.key !== subKey;
  const loadingUsers = subKey !== null && isSuperAdmin && usersState?.key !== subKey;
  const error = errorState && errorState.key === subKey ? errorState.message : null;

  const clientMap = useMemo(
    () => new Map(allClients.map((c) => [c.id, c])),
    [allClients]
  );

  const clients = useMemo(
    () => allClients.filter((c) => !c.archived),
    [allClients]
  );

  const addClient = useCallback(async (client: Omit<Client, 'id'>) => {
    await clientService.create(client);
  }, []);

  const updateClient = useCallback(async (id: string, client: Partial<Client>) => {
    await clientService.update(id, client);
  }, []);

  const deleteClient = useCallback(async (id: string) => {
    return clientService.deleteSafe(id);
  }, []);

  const addSale = useCallback(
    async (saleData: ValidatedSaleInput) => {
      const targetClient = clientMap.get(saleData.clientId);
      const existingSaleNumbers = sales.map((s) => s.saleNumber).filter(Boolean);
      return saleService.createAtomic(saleData, {
        existingSaleNumbers,
        client: targetClient,
      });
    },
    [clientMap, sales]
  );

  const updateSale = useCallback(async (id: string, saleData: Partial<Sale>) => {
    await saleService.update(id, saleData);
  }, []);

  const deleteSale = useCallback(async (id: string) => {
    await saleService.delete(id);
  }, []);

  const saveCompanyProfile = useCallback(async (profile: Partial<CompanyProfile>) => {
    const saved = await settingsService.saveCompanyProfile(profile);
    setCompanyProfileOverride({ key: subKey, data: saved });
    return saved;
  }, [subKey]);

  const loading = loadingClients || loadingSales || loadingUsers;

  const value = useMemo<StoreContextValue>(
    () => ({
      clients,
      clientMap,
      sales,
      users,
      companyProfile,
      loading,
      error,
      isSalesTruncated,
      isClientsTruncated,
      retryStore,
      addClient,
      updateClient,
      deleteClient,
      addSale,
      updateSale,
      deleteSale,
      saveCompanyProfile,
    }),
    [
      clients,
      clientMap,
      sales,
      users,
      companyProfile,
      loading,
      error,
      isSalesTruncated,
      isClientsTruncated,
      retryStore,
      addClient,
      updateClient,
      deleteClient,
      addSale,
      updateSale,
      deleteSale,
      saveCompanyProfile,
    ]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStoreContext(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore debe utilizarse dentro de StoreProvider.');
  }
  return ctx;
}
