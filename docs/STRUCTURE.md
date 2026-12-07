# Estructura del Proyecto — MÄKA Baby CRM v2

Arquitectura basada en **Next.js 16 (App Router)**, **React 19**, **TypeScript 5 (strict + `noUncheckedIndexedAccess`)**, **Firebase 12** y **Tailwind CSS v4**.

```text
src/
├── proxy.ts                       # Frontera de servidor Next.js 16 (valida cookie HttpOnly maka_session)
├── app/
│   ├── layout.tsx                 # RootLayout (fuentes, metadatos, Skip Link y AuthProvider)
│   ├── page.tsx                   # Redirección raíz -> /dashboard
│   ├── error.tsx                  # Error boundary de segmentos de ruta (unstable_retry)
│   ├── global-error.tsx           # Error boundary global de RootLayout
│   ├── not-found.tsx              # Vista 404 personalizada
│   ├── globals.css                # Tokens @theme, @layer components y reglas @media print
│   ├── api/
│   │   └── auth/session/route.ts  # Gestión de cookie HttpOnly verificada contra Identity Toolkit
│   ├── login/page.tsx             # Inicio de sesión y recuperación de contraseña
│   ├── register/page.tsx          # Redirección server-side -> /login (registro público cerrado)
│   └── (protected)/               # Route Group autenticado con persistencia de layout y caché
│       ├── layout.tsx             # Monta DashboardLayout + Sidebar + StoreProvider una sola vez
│       ├── dashboard/page.tsx     # KPIs mensuales/anuales, actividad reciente y resumen anual
│       ├── clients/page.tsx       # Directorio de clientes con archivado seguro (integridad fiscal)
│       ├── sales/page.tsx         # Facturación, pagos locales (America/Bogota) e impresión bajo demanda
│       ├── users/page.tsx         # Gestión de usuarios y revocación (exclusivo Super Admin)
│       └── settings/page.tsx      # Perfil con reautenticación y configuración de remitente
├── components/
│   ├── layout/                    # DashboardLayout y Sidebar accesible
│   ├── sales/                     # SaleForm y PrintView (factura y etiqueta sin PII hardcodeada)
│   └── ui/                        # Componentes reutilizables (Modal accesible con trampa de foco)
├── config/
│   └── app.config.ts              # Constantes de dominio, roles, estados y zona horaria
├── context/
│   ├── AuthContext.tsx            # Autenticación fail-closed con perfil reactivo y cookie de sesión
│   └── StoreContext.tsx           # Estado compartido de Firestore con límites y clientMap O(1)
├── hooks/
│   └── useStore.ts                # Hook público consumidor de StoreContext
├── lib/
│   ├── firebase.ts                # Inicialización segura HMR de Firebase + App Check opcional
│   ├── firebase-errors.ts         # Traductor centralizado de errores Firebase al español
│   ├── dashboard-metrics.ts       # Motor puro de métricas y KPIs del Dashboard
│   ├── session.ts                 # Verificación estructural de claims JWT de Firebase
│   ├── utils.ts                   # Formateadores COP y fechas en zona America/Bogota
│   └── validation.ts              # Validación y sanitización estricta de ventas, clientes y claves
├── services/
│   └── firebase.service.ts        # Capa unificada de acceso a datos y folios transaccionales
└── types/
    └── index.ts                   # Contratos TypeScript derivados de constantes de dominio
```
