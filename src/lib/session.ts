export interface VerifiedTokenPayload {
  sub: string;
  aud: string;
  iss: string;
  exp: number;
  iat: number;
  email?: string;
}

function decodeBase64Url(segment: string): string | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(padded, 'base64').toString('utf8');
    }
    return atob(padded);
  } catch {
    return null;
  }
}

/**
 * Valida estructuralmente las claims de un Firebase ID Token (JWT) para chequeos rápidos en Proxy y API.
 */
export function verifyFirebaseJwtClaims(
  token: string | undefined | null,
  expectedProjectId: string | undefined,
  nowSeconds = Math.floor(Date.now() / 1000)
): VerifiedTokenPayload | null {
  if (!token || !expectedProjectId) return null;

  const parts = token.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    return null;
  }

  const rawPayload = decodeBase64Url(parts[1]);
  if (!rawPayload) return null;

  try {
    const payload = JSON.parse(rawPayload) as Partial<VerifiedTokenPayload>;
    if (
      typeof payload.sub !== 'string' ||
      payload.sub.length === 0 ||
      payload.sub.length > 128 ||
      payload.aud !== expectedProjectId ||
      payload.iss !== `https://securetoken.google.com/${expectedProjectId}` ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSeconds ||
      typeof payload.iat !== 'number' ||
      payload.iat > nowSeconds + 300
    ) {
      return null;
    }

    return {
      sub: payload.sub,
      aud: payload.aud,
      iss: payload.iss,
      exp: payload.exp,
      iat: payload.iat,
      email: typeof payload.email === 'string' ? payload.email : undefined,
    };
  } catch {
    return null;
  }
}
