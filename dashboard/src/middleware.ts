import { NextRequest, NextResponse } from 'next/server';

// Cheap edge check only; real session validation happens server-side on every page/API call.
export function middleware(req: NextRequest) {
  if (!req.cookies.get('midnight_session')) {
    return NextResponse.redirect(new URL('/', req.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ['/dashboard/:path*'] };
