import { APP_CONFIG } from '@/config/app.config';

export function getFriendlyFirebaseError(
  err: unknown,
  fallback = 'Ocurrió un error inesperado. Intenta nuevamente.'
): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = String((err as { code: unknown }).code);
    switch (code) {
      case 'auth/invalid-credential':
      case 'auth/user-not-found':
      case 'auth/wrong-password':
        return 'Correo electrónico o contraseña incorrectos.';
      case 'auth/invalid-email':
        return 'El formato del correo electrónico no es válido.';
      case 'auth/email-already-in-use':
        return 'Este correo electrónico ya se encuentra registrado.';
      case 'auth/weak-password':
        return `La contraseña es demasiado débil. Usa al menos ${APP_CONFIG.passwordMinLength} caracteres con letras y números.`;
      case 'auth/requires-recent-login':
        return 'Por seguridad, vuelve a iniciar sesión o confirma tu contraseña actual antes de cambiar tu clave.';
      case 'auth/too-many-requests':
        return 'Demasiados intentos seguidos. Por seguridad, espera unos minutos antes de reintentar.';
      case 'auth/user-disabled':
        return 'Esta cuenta ha sido deshabilitada. Contacta al administrador.';
      case 'auth/network-request-failed':
      case 'unavailable':
        return 'Error de conexión con el servidor. Verifica tu acceso a internet.';
      case 'permission-denied':
      case 'firestore/permission-denied':
        return 'No tienes permisos suficientes para realizar esta operación.';
      case 'not-found':
      case 'firestore/not-found':
        return 'El registro solicitado ya no existe.';
      case 'already-exists':
      case 'firestore/already-exists':
        return 'El registro ya existe en la base de datos.';
      case 'resource-exhausted':
      case 'firestore/resource-exhausted':
        return 'Se alcanzó temporalmente el límite de solicitudes. Intenta en unos segundos.';
      case 'deadline-exceeded':
      case 'firestore/deadline-exceeded':
        return 'La operación tardó demasiado debido a una conexión lenta. Intenta nuevamente.';
      case 'failed-precondition':
      case 'firestore/failed-precondition':
        return 'No se cumplen las condiciones necesarias para completar la operación.';
      default:
        return fallback;
    }
  }

  return fallback;
}
