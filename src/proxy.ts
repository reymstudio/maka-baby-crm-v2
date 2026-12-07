import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { APP_CONFIG } from '@/config/app.config';
import { verifyFirebaseJwtClaims } from '@/lib/session';

const PROTECTED_PREFIXES = ['/dashboard', '/sales', '/clients', '/users', '/settings'];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === '/register') {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (!isProtected) {
    return NextResponse.next();
  }

  const sessionToken = request.cookies.get(APP_CONFIG.sessionCookieName)?.value;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const claims = verifyFirebaseJwtClaims(sessionToken, projectId);

  if (!claims) {
    const loginUrl = new URL('/login', request.url);
    const response = NextResponse.redirect(loginUrl);
    if (sessionToken) {
      response.cookies.delete(APP_CONFIG.sessionCookieName);
    }
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/register',
    '/dashboard/:path*',
    '/sales/:path*',
    '/clients/:path*',
    '/users/:path*',
    '/settings/:path*',
  ],
};
