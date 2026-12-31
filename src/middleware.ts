import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';

const PROTECTED_PREFIXES = ['/dashboard', '/listings', '/escrow', '/admin'];
const ADMIN_PREFIX = '/admin';

function isProtectedPath(pathname: string) {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function copyCookies(source: NextResponse, target: NextResponse) {
  source.cookies.getAll().forEach((cookie) => {
    target.cookies.set(cookie);
  });
  return target;
}

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  let response = NextResponse.next({ request: req });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return response;
  }

  // Refresh auth cookies on every matched request so SSR/route handlers stay in sync
  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return req.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => req.cookies.set(name, value));
        response = NextResponse.next({ request: req });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  // Always call getUser() (not getSession()) to verify the token with Supabase Auth
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!isProtectedPath(pathname)) {
    return response;
  }

  const nextTarget = `${pathname}${search}`;

  if (!user) {
    const loginUrl = new URL('/login', req.url);
    loginUrl.searchParams.set('next', nextTarget);
    return copyCookies(response, NextResponse.redirect(loginUrl));
  }

  if (pathname === ADMIN_PREFIX || pathname.startsWith(`${ADMIN_PREFIX}/`)) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role, is_active')
      .eq('id', user.id)
      .maybeSingle();

    if (profile?.is_active === false) {
      const loginUrl = new URL('/login', req.url);
      loginUrl.searchParams.set('error', 'account_deactivated');
      return copyCookies(response, NextResponse.redirect(loginUrl));
    }

    if (profile?.role !== 'admin') {
      return copyCookies(
        response,
        NextResponse.redirect(new URL('/dashboard', req.url))
      );
    }

    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.currentLevel !== 'aal2') {
      const mfaUrl = new URL('/login', req.url);
      mfaUrl.searchParams.set('mfa', '1');
      mfaUrl.searchParams.set('next', nextTarget);
      return copyCookies(response, NextResponse.redirect(mfaUrl));
    }
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|images/|api/auth/).*)',
  ],
};
