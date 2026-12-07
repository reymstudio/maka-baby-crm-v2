import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore, initializeFirestore } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
  throw new Error(
    'Faltan variables de entorno de Firebase. Verifica tu archivo .env.local'
  );
}

const hasExistingApp = getApps().length > 0;
export const app = hasExistingApp ? getApp() : initializeApp(firebaseConfig);

export const db = hasExistingApp
  ? getFirestore(app)
  : initializeFirestore(app, {
      ignoreUndefinedProperties: true,
    });

export const auth = getAuth(app);

let appCheckInitialized = false;

export async function initFirebaseAppCheck(): Promise<void> {
  if (
    appCheckInitialized ||
    typeof window === 'undefined' ||
    !process.env.NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY
  ) {
    return;
  }
  appCheckInitialized = true;
  try {
    const { initializeAppCheck, ReCaptchaEnterpriseProvider } = await import(
      'firebase/app-check'
    );
    initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(
        process.env.NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY
      ),
      isTokenAutoRefreshEnabled: true,
    });
  } catch {
    // Evita bloquear la app si App Check falla al cargar en entorno restringido
  }
}
