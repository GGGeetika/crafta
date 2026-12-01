import { NextResponse, type NextRequest } from 'next/server';
import { studioAccess } from '@/lib/studioAuth';

/** Ask for the Studio password before any /studio page. Pages re-check it themselves. */
export function proxy(request: NextRequest) {
  const access = studioAccess(request.headers.get('authorization'));
  if (access === 'ok') return NextResponse.next();
  if (access === 'unset') return new NextResponse('The Studio is not set up yet: add STUDIO_PASSWORD in the Vercel project settings.', { status: 503 });
  return new NextResponse('Password required.', { status: 401, headers: { 'WWW-Authenticate': 'Basic realm="Crafta Studio", charset="UTF-8"' } });
}

export const config = { matcher: ['/studio', '/studio/:path*'] };
