export const APP_CONFIG = {
  name: 'MÄKA Baby CRM',
  version: '2.0.0',
  defaultRole: 'Vendedor' as const,
  businessTimeZone: 'America/Bogota',
  passwordMinLength: 12,
  sessionCookieName: 'maka_session',
  pageSize: 100,
} as const;

export const USER_ROLES = {
  SUPER_ADMIN: 'Super Admin',
  ADMIN: 'Admin',
  VENDEDOR: 'Vendedor',
  VISITA: 'Visita',
} as const;

export const VALID_USER_ROLES = [
  USER_ROLES.SUPER_ADMIN,
  USER_ROLES.ADMIN,
  USER_ROLES.VENDEDOR,
  USER_ROLES.VISITA,
] as const;

export const SALE_STATUS = {
  PENDIENTE: 'Pendiente',
  PAGADO: 'Pagado',
  CANCELADO: 'Cancelado',
} as const;

export const VALID_SALE_STATUSES = [
  SALE_STATUS.PENDIENTE,
  SALE_STATUS.PAGADO,
  SALE_STATUS.CANCELADO,
] as const;
