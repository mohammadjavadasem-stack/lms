import { NextResponse, type NextRequest } from 'next/server';
import { importSPKI, jwtVerify, type KeyLike } from 'jose';

type UserRole = 'ADMIN' | 'TEACHER' | 'STUDENT';

const ROLE_HOME_PATH: Record<UserRole, string> = {
  ADMIN: '/admin/dashboard',
  TEACHER: '/teacher/dashboard',
  STUDENT: '/student/dashboard',
};

const PROTECTED_ROUTES: Array<{ prefix: string; allowedRoles: UserRole[] }> = [
  { prefix: '/admin', allowedRoles: ['ADMIN'] },
  { prefix: '/teacher', allowedRoles: ['TEACHER', 'ADMIN'] },
  { prefix: '/student', allowedRoles: ['STUDENT'] },
];

const AUTH_PAGES = ['/login', '/staff-login'];

let cachedPublicKey: KeyLike | CryptoKey | null = null;

async function getJwtPublicKey(): Promise<KeyLike | CryptoKey | null> {
  if (cachedPublicKey) return cachedPublicKey;
  const base64Key = process.env.JWT_PUBLIC_KEY_BASE64;
  if (!base64Key) return null;
  const pem = atob(base64Key);
  cachedPublicKey = await importSPKI(pem, 'RS256');
  return cachedPublicKey;
}

async function verifyEdgeToken(
  token: string,
): Promise<{ sub: string; role: UserRole } | null> {
  try {
    const publicKey = await getJwtPublicKey();
    if (!publicKey) return null;
    const { payload } = await jwtVerify(token, publicKey, {
      algorithms: ['RS256'],
    });
    if (
      typeof payload.sub === 'string' &&
      (payload.role === 'ADMIN' ||
        payload.role === 'TEACHER' ||
        payload.role === 'STUDENT')
    ) {
      return { sub: payload.sub, role: payload.role };
    }
    return null;
  } catch {
    return null;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  const matchedProtected = PROTECTED_ROUTES.find((r) =>
    pathname.startsWith(r.prefix),
  );
  const isAuthPage = AUTH_PAGES.some((p) => pathname.startsWith(p));

  if (!matchedProtected && !isAuthPage) {
    return NextResponse.next();
  }

  // اگر در محیط توسعه کلید عمومی در apps/web ست نشده باشد، AuthBootstrap سمت کلاینت بررسی می‌کند
  if (!process.env.JWT_PUBLIC_KEY_BASE64) {
    return NextResponse.next();
  }

  const rawCookie = request.cookies.get('auth_edge_token')?.value;
  const session = rawCookie ? await verifyEdgeToken(rawCookie) : null;

  if (isAuthPage) {
    if (session) {
      return NextResponse.redirect(
        new URL(ROLE_HOME_PATH[session.role], request.url),
      );
    }
    return NextResponse.next();
  }

  if (matchedProtected && !session) {
    const loginPath =
      pathname.startsWith('/admin') || pathname.startsWith('/teacher')
        ? '/staff-login'
        : '/login';
    const redirectUrl = new URL(loginPath, request.url);
    redirectUrl.searchParams.set('next', `${pathname}${search}`);

    const response = NextResponse.redirect(redirectUrl);
    if (rawCookie) response.cookies.delete('auth_edge_token');
    return response;
  }

  if (
    matchedProtected &&
    session &&
    !matchedProtected.allowedRoles.includes(session.role)
  ) {
    return NextResponse.redirect(
      new URL(ROLE_HOME_PATH[session.role], request.url),
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/admin/:path*',
    '/teacher/:path*',
    '/student/:path*',
    '/login',
    '/staff-login',
  ],
};
