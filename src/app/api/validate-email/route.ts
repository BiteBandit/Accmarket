import { NextResponse } from 'next/server';

const LOCAL_DISPOSABLE_DOMAINS = new Set([
  'mailinator.com',
  'guerrillamail.com',
  'guerrillamail.net',
  'guerrillamail.org',
  'guerrillamailblock.com',
  'temp-mail.org',
  'temp-mail.io',
  '10minutemail.com',
  '10minutemail.net',
  'yopmail.com',
  'yopmail.fr',
  'yopmail.net',
  'trashmail.com',
  'trashmail.net',
  'tempmail.com',
  'tempmail.net',
  'sharklasers.com',
  'dispostable.com',
  'getnada.com',
  'nada.email',
  'maildrop.cc',
  'throwawaymail.com',
  'fakeinbox.com',
  'mintemail.com',
  'mohmal.com',
  'emailondeck.com',
  'burnermail.io',
  'mailnesia.com',
  'mytemp.email',
  'incognitomail.org',
]);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

async function checkDisposableViaPublicApis(
  email: string,
  domain: string
): Promise<boolean> {
  // 1. Primary: DeBounce free disposable API (no API key required)
  try {
    const debounceRes = await fetch(
      `https://disposable.debounce.io/?email=${encodeURIComponent(email)}`,
      {
        method: 'GET',
        cache: 'no-store',
        signal: AbortSignal.timeout(2500),
      }
    );

    if (debounceRes.ok) {
      const data = await debounceRes.json();
      if (data?.disposable === 'true' || data?.disposable === true) return true;
      if (data?.disposable === 'false' || data?.disposable === false) return false;
    }
  } catch {
    // Fall through to backup provider on timeout or network error
  }

  // 2. Backup: Kickbox Open disposable API (domain-only check, no API key required)
  try {
    const kickboxRes = await fetch(
      `https://open.kickbox.com/v1/disposable/${encodeURIComponent(domain)}`,
      {
        method: 'GET',
        cache: 'no-store',
        signal: AbortSignal.timeout(2500),
      }
    );

    if (kickboxRes.ok) {
      const data = await kickboxRes.json();
      if (data?.disposable === true) return true;
    }
  } catch {
    // Fail open if both external endpoints are unreachable
  }

  return false;
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const rawEmail = body?.email;

    if (!rawEmail || typeof rawEmail !== 'string') {
      return NextResponse.json(
        { allowed: false, reason: 'Please enter a valid email address.' },
        { status: 400 }
      );
    }

    const cleanEmail = rawEmail.trim().toLowerCase();

    if (!EMAIL_REGEX.test(cleanEmail)) {
      return NextResponse.json(
        { allowed: false, reason: 'Please enter a valid email address.' },
        { status: 400 }
      );
    }

    const domain = cleanEmail.split('@')[1];
    if (!domain) {
      return NextResponse.json(
        { allowed: false, reason: 'Please enter a valid email address.' },
        { status: 400 }
      );
    }

    // 1. Instant local blocklist check
    if (LOCAL_DISPOSABLE_DOMAINS.has(domain)) {
      return NextResponse.json(
        {
          allowed: false,
          reason:
            'Disposable or temporary email addresses are not permitted on AccMarket.',
        },
        { status: 403 }
      );
    }

    // 2. Live check against DeBounce + Kickbox backup
    const isDisposable = await checkDisposableViaPublicApis(cleanEmail, domain);
    if (isDisposable) {
      return NextResponse.json(
        {
          allowed: false,
          reason:
            'Please use a permanent email address to create an AccMarket account.',
        },
        { status: 403 }
      );
    }

    return NextResponse.json({ allowed: true });
  } catch {
    // Fail open on unexpected server errors so legitimate users are not blocked
    return NextResponse.json({ allowed: true });
  }
}
