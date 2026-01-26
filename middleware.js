import { NextResponse } from 'next/server';

export function middleware(req) {
  const { pathname } = req.nextUrl;

  // Public paths / exemptions
  if (
    pathname.startsWith('/login') ||
    pathname.startsWith('/api/auth') ||
    pathname.startsWith('/api/logout') ||
    pathname.startsWith('/api/latest') || // must remain open for the Chrome extension
    pathname.startsWith('/api/updates/win/latest.yml') || // electron auto-update manifest
    pathname.startsWith('/api/updates/win/upload') || // blob client-upload token exchange (avoid redirect)
    pathname.startsWith('/api/ext/login') || // extension login
    pathname.startsWith('/api/ext/me') ||    // extension session check
    pathname.startsWith('/api/ext/ping') ||  // extension heartbeat
    pathname.startsWith('/api/ext/lots') ||  // extension checked history
    pathname.startsWith('/api/ext/review') || // extension review queue
    pathname.startsWith('/api/ext/bids') ||  // extension bids log
    pathname.startsWith('/_next') ||
    pathname === '/favicon.ico'
  ) {
    return NextResponse.next();
  }

  // Admin protected areas
  const isProtected =
    pathname === '/' ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/api/upload') ||
    pathname.startsWith('/api/uploads') ||
    pathname.startsWith('/api/ext/admin');

  if (!isProtected) return NextResponse.next();

  const authed = req.cookies.get('awad_admin_auth')?.value === '1';
  if (authed) return NextResponse.next();

  const url = req.nextUrl.clone();
  url.pathname = '/login';
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/', '/admin/:path*', '/api/:path*']
};
