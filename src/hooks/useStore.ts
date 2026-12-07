"use client";

import { useStoreContext, type StoreContextValue } from '@/context/StoreContext';

export const useStore = (): StoreContextValue => {
  return useStoreContext();
};
