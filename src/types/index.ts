import { SALE_STATUS, USER_ROLES } from '@/config/app.config';

export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];

export type SaleStatus = (typeof SALE_STATUS)[keyof typeof SALE_STATUS];

export interface User {
  id: string;
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  disabled?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Client {
  id: string;
  name: string;
  commercialName?: string;
  phone: string;
  email?: string;
  address?: string;
  complemento?: string;
  barrio?: string;
  ciudad?: string;
  departamento?: string;
  nit?: string;
  archived?: boolean;
  archivedAt?: string;
  createdAt: string;
}

export interface ClientSnapshot {
  name: string;
  commercialName?: string;
  phone?: string;
  email?: string;
  address?: string;
  complemento?: string;
  barrio?: string;
  ciudad?: string;
  departamento?: string;
  nit?: string;
}

export interface SaleItem {
  id: string;
  description: string;
  quantity: number;
  price: number;
}

export interface Sale {
  id: string;
  saleNumber: string;
  clientId: string;
  clientName?: string;
  clientSnapshot?: ClientSnapshot;
  items: SaleItem[];
  subtotal: number;
  discount: number;
  grandTotal: number;
  date: string;
  paid: boolean;
  paymentDate?: string | null;
  status: SaleStatus;
  notes?: string;
}

export interface CompanyProfile {
  senderName: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  phone: string;
  updatedAt?: string;
}
