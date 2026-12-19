import { NextResponse, type NextRequest } from 'next/server';
const protectedRoutes = [
  '/home',
  '/activity',
  '/cards',
  '/people',
  '/lending',
  '/borrowing',
  '/loans',
  '/insights',
  '/settings',
];
/** Fast cookie-presence redirect only. Server layouts and APIs verify JWT + database revocation. */
export function middleware(request: NextRequest) {
  const protectedPage = protectedRoutes.some(
    (path) => request.nextUrl.pathname === path || request.nextUrl.pathname.startsWith(`${path}/`),
  );
  const hasCookie = request.cookies
    .getAll()
    .some((cookie) => /^(?:__Secure-)?authjs\.session-token(?:\.\d+)?$/.test(cookie.name));
  if (protectedPage && !hasCookie) {
    const login = new URL('/login', request.url);
    login.searchParams.set('callbackUrl', request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}
export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|icons|manifest.json|sw.js|offline).*)'],
};
