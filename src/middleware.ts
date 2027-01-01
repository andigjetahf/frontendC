import { NextRequest, NextResponse } from 'next/server';

/**
 * Mbrojtje ne nivel Edge per rruget e mbrojtura:
 * Kur cookie afatshkurter `access_token` (15 min) ka skaduar pas pasivitetit,
 * nuk bejme redirect te menjehershem te /login sepse `refresh_token` ka
 * path=/api/v1/auth dhe nuk duket ne middleware. Faqja lejohet te ngarkohet
 * qe AuthProvider / api-client.ts te ekzekutojne automatikisht POST /auth/refresh
 * dhe te ridrejtojne te /login vetem nese sesioni nuk mund te rifreskohet.
 */
export function middleware(_request: NextRequest) {
  return NextResponse.next();
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/clubs/:path*',
    '/projects/:path*',
    '/catalog/:path*',
    '/materials/:path*',
    '/notifications/:path*',
    '/admin/:path*',
  ],
};
