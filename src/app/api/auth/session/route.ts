import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { APP_CONFIG } from '@/config/app.config';
import { verifyFirebaseJwtClaims } from '@/lib/session';

interface IdentityLookupResponse {
  users?: Array<{
    localId?: string;
    disabled?: boolean;
  }>;
}

async function verifyWithIdentityToolkit(idToken: string, expectedUid: string): Promise<'valid' | 'revoked' | 'unreachable'> {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!apiKey) return 'revoked';

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: controller.signal,
        cache: 'no-store',
      }
    );

    if (!res.ok) {
      return 'revoked';
    }

    const body = (await res.json()) as IdentityLookupResponse;
    const account = body.users?.[0];
    if (!account || account.localId !== expectedUid || account.disabled === true) {
      return 'revoked';
    }
    return 'valid';
  } catch {
    return 'unreachable';
  } finally {
    clearTimeout(timeout);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { idToken?: unknown };
    const idToken = typeof body?.idToken === 'string' ? body.idToken.trim() : '';
    const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;

    const claims = verifyFirebaseJwtClaims(idToken, projectId);
    if (!claims) {
      return NextResponse.json(
        { ok: false, error: 'Token de sesión inválido o expirado.' },
        { status: 401 }
      );
    }

    const remoteCheck = await verifyWithIdentityToolkit(idToken, claims.sub);
    if (remoteCheck === 'revoked') {
      return NextResponse.json(
        { ok: false, error: 'La sesión fue revocada o la cuenta está deshabilitada.' },
        { status: 401 }
      );
    }
    if (remoteCheck === 'unreachable') {
      return NextResponse.json(
        { ok: false, error: 'No se pudo verificar la sesión con el servicio de autenticación.' },
        { status: 503 }
      );
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const maxAge = Math.max(60, Math.min(claims.exp - nowSec, 60 * 60));

    const response = NextResponse.json({ ok: true });
    response.cookies.set({
      name: APP_CONFIG.sessionCookieName,
      value: idToken,
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge,
    });

    return response;
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Solicitud de sesión malformada.' },
      { status: 400 }
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: APP_CONFIG.sessionCookieName,
    value: '',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return response;
}
