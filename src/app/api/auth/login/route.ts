import { NextRequest, NextResponse, after } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import {
  computeBackoffSeconds,
  COOLING_TIER_FAILURE_THRESHOLD,
  COOLING_TIER_WINDOW_MS,
  GENERIC_AUTH_ERROR,
  getClientContext,
  IP_COOLDOWN_BURST_THRESHOLD,
  IP_COOLDOWN_SECONDS,
  IP_TURNSTILE_BURST_THRESHOLD,
  sha256,
} from '@/lib/security/login-guard';
import { sendNewIpLoginAlert } from '@/lib/security/login-alerts';

const IP_BURST_OUTCOMES = ['failure', 'challenged', 'banned'] as const;
const KNOWN_IP_WINDOW_DAYS = 30;
const ALERT_DEDUPE_TTL_SECONDS = 900; // 15 minutes
const TURNSTILE_TIMEOUT_MS = 5000;

async function verifyTurnstile(token: string | undefined, remoteIp?: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret || !token) return false;
  const body = new URLSearchParams({ secret, response: token });
  if (remoteIp) body.set('remoteip', remoteIp);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TURNSTILE_TIMEOUT_MS);
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
      signal: controller.signal,
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return Boolean(data.success);
  } catch (err) {
    console.error('Turnstile verification failed:', err);
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function claimLoginAlertSlot(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminDb: { from: (table: string) => any },
  dedupeKey: string,
  ttlSeconds = ALERT_DEDUPE_TTL_SECONDS
): Promise<boolean> {
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();

  await adminDb.from('login_alert_dedupes').delete().lt('expires_at', nowIso);

  const { error } = await adminDb
    .from('login_alert_dedupes')
    .insert({ dedupe_key: dedupeKey, expires_at: expiresAt });

  if (!error) return true;
  if ((error as { code?: string }).code === '23505') return false;

  console.error('Alert dedupe claim failed:', error);
  return true;
}

function mapSignInError(authError: { message?: string; code?: string } | null): {
  error: string;
  status: number;
  reason: 'unconfirmed_email' | 'invalid_email' | 'invalid_credentials' | 'banned' | 'other';
} {
  const code = (authError?.code ?? '').toLowerCase();
  const msg = (authError?.message ?? '').toLowerCase();

  if (code === 'email_not_confirmed' || msg.includes('email not confirmed')) {
    return {
      error: 'Please verify your email address before signing in.',
      status: 403,
      reason: 'unconfirmed_email',
    };
  }

  if (
    code === 'validation_failed' ||
    msg.includes('unable to validate email') ||
    msg.includes('invalid email')
  ) {
    return {
      error: 'Please enter a valid email address.',
      status: 400,
      reason: 'invalid_email',
    };
  }

  if (code === 'user_banned' || msg.includes('banned')) {
    return {
      error: 'Account is inactive. Contact support.',
      status: 403,
      reason: 'banned',
    };
  }

  if (code === 'invalid_credentials' || msg.includes('invalid login credentials')) {
    return {
      error: 'Incorrect email or password.',
      status: 401,
      reason: 'invalid_credentials',
    };
  }

  return {
    error: GENERIC_AUTH_ERROR,
    status: 401,
    reason: 'other',
  };
}

export async function POST(req: NextRequest) {
  let payload: { email?: string; password?: string; turnstileToken?: string };
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const email = (payload.email ?? '').trim().toLowerCase();
  const password = payload.password ?? '';
  if (!email || email.length > 254) {
    return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
  }
  if (!password || password.length > 256) {
    return NextResponse.json({ error: 'Please enter your password.' }, { status: 400 });
  }

  const ctx = getClientContext(req.headers);
  const emailHash = sha256(email);

  const adminDb = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  );

  const nowMs = Date.now();
  const windowStart = new Date(nowMs - COOLING_TIER_WINDOW_MS).toISOString();

  const [{ data: emailFails }, { data: ipEvents }, { data: emailBans }] = await Promise.all([
    adminDb
      .from('login_security_events')
      .select('id, country_code, created_at')
      .eq('email_hash', emailHash)
      .eq('outcome', 'failure')
      .gte('created_at', windowStart)
      .order('created_at', { ascending: true }),
    adminDb
      .from('login_security_events')
      .select('id, outcome, email_hash, created_at')
      .eq('ip_hash', ctx.ipHash)
      .in('outcome', [...IP_BURST_OUTCOMES])
      .gte('created_at', windowStart)
      .order('created_at', { ascending: true }),
    adminDb
      .from('login_security_events')
      .select('id, created_at')
      .eq('email_hash', emailHash)
      .eq('outcome', 'banned')
      .gte('created_at', windowStart)
      .order('created_at', { ascending: true }),
  ]);

  const failCount = emailFails?.length ?? 0;
  const banCount = emailBans?.length ?? 0;
  const ipBurst = ipEvents?.length ?? 0;
  const distinctFailedEmails = new Set(
    (ipEvents ?? [])
      .filter((row) => row.outcome === 'failure' && row.email_hash)
      .map((row) => row.email_hash)
  ).size;
  const distinctCountries = new Set(
    (emailFails ?? []).map((r) => r.country_code).filter(Boolean)
  );
  const geoShift = Boolean(
    ctx.country && distinctCountries.size > 0 && !distinctCountries.has(ctx.country)
  );
  const riskScore =
    failCount * 25 +
    banCount * 30 +
    (ipBurst >= 15 ? 35 : 0) +
    (distinctFailedEmails >= 5 ? 20 : 0) +
    (geoShift ? 30 : 0);
  const requireTurnstile =
    failCount >= 2 ||
    banCount >= 1 ||
    ipBurst >= IP_TURNSTILE_BURST_THRESHOLD ||
    riskScore >= 50;

  // 1. Per-email cooling tier (10+ failures in 15m)
  if (failCount >= COOLING_TIER_FAILURE_THRESHOLD && emailFails?.length) {
    const latestMs = new Date(emailFails[emailFails.length - 1].created_at).getTime();
    const retryAfter = Math.max(
      1,
      Math.ceil((latestMs + COOLING_TIER_WINDOW_MS - nowMs) / 1000)
    );

    await adminDb.from('login_security_events').insert({
      email_hash: emailHash,
      ip_hash: ctx.ipHash,
      country_code: ctx.country,
      user_agent_hash: ctx.uaHash,
      outcome: 'locked',
      risk_score: riskScore,
    });

    return NextResponse.json(
      {
        ok: false,
        locked: true,
        scope: 'email',
        error:
          'Too many failed attempts for this email. Please try again later or reset your password.',
        retryAfter,
        requireTurnstile: true,
      },
      { status: 429, headers: { 'Retry-After': String(retryAfter) } }
    );
  }

  // 2. Per-IP burst throttle (prevents credential spraying across rotated emails)
  if (ipBurst >= IP_COOLDOWN_BURST_THRESHOLD && ipEvents?.length) {
    const latestIpMs = new Date(ipEvents[ipEvents.length - 1].created_at).getTime();
    const retryAfter = Math.max(
      1,
      Math.ceil((latestIpMs + IP_COOLDOWN_SECONDS * 1000 - nowMs) / 1000)
    );

    await adminDb.from('login_security_events').insert({
      email_hash: emailHash,
      ip_hash: ctx.ipHash,
      country_code: ctx.country,
      user_agent_hash: ctx.uaHash,
      outcome: 'blocked',
      risk_score: riskScore + 25,
    });

    return NextResponse.json(
      {
        ok: false,
        locked: false,
        scope: 'ip',
        error:
          'Too many sign-in attempts from this network. Complete verification or wait before trying again.',
        retryAfter,
        requireTurnstile: true,
      },
      { status: 429, headers: { 'Retry-After': String(retryAfter) } }
    );
  }

  // 3. Per-email exponential backoff
  const backoffSec = computeBackoffSeconds(failCount);
  if (backoffSec > 0 && emailFails?.length) {
    const latest = new Date(emailFails[emailFails.length - 1].created_at).getTime();
    const retryAfter = Math.ceil((latest + backoffSec * 1000 - nowMs) / 1000);
    if (retryAfter > 0) {
      await adminDb.from('login_security_events').insert({
        email_hash: emailHash,
        ip_hash: ctx.ipHash,
        country_code: ctx.country,
        user_agent_hash: ctx.uaHash,
        outcome: 'blocked',
        risk_score: riskScore,
      });
      return NextResponse.json(
        {
          ok: false,
          locked: false,
          scope: 'email',
          error: 'Too many sign-in attempts. Please wait before trying again.',
          retryAfter,
          requireTurnstile: true,
        },
        { status: 429, headers: { 'Retry-After': String(retryAfter) } }
      );
    }
  }

  // 4. Adaptive Turnstile gate
  if (requireTurnstile) {
    const rawIp =
      req.headers.get('cf-connecting-ip') ||
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip')?.trim();
    const ok = await verifyTurnstile(payload.turnstileToken, rawIp);
    if (!ok) {
      await adminDb.from('login_security_events').insert({
        email_hash: emailHash,
        ip_hash: ctx.ipHash,
        country_code: ctx.country,
        user_agent_hash: ctx.uaHash,
        outcome: 'challenged',
        risk_score: riskScore,
      });
      return NextResponse.json(
        {
          ok: false,
          error: 'Please complete the security verification challenge.',
          requireTurnstile: true,
        },
        { status: 403 }
      );
    }
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (list) =>
          list.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
      },
    }
  );

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    const mapped = mapSignInError(error);
    const eventOutcome = mapped.reason === 'banned' ? 'banned' : 'failure';

    await adminDb.from('login_security_events').insert({
      email_hash: emailHash,
      ip_hash: ctx.ipHash,
      country_code: ctx.country,
      user_agent_hash: ctx.uaHash,
      outcome: eventOutcome,
      risk_score: riskScore + (mapped.reason === 'banned' ? 30 : 15),
    });

    const nextFails = mapped.reason === 'banned' ? failCount : failCount + 1;
    const shouldBackoff =
      mapped.reason !== 'unconfirmed_email' && mapped.reason !== 'banned';

    return NextResponse.json(
      {
        ok: false,
        error: mapped.error,
        reason: mapped.reason,
        requireTurnstile: nextFails >= 2 || banCount >= 1 || requireTurnstile,
        retryAfter: shouldBackoff ? computeBackoffSeconds(nextFails) : 0,
      },
      { status: mapped.status }
    );
  }

  const { data: profile } = await adminDb
    .from('profiles')
    .select('is_active, role, email_notifications, telegram_notifications, telegram_chat_id')
    .eq('id', data.user.id)
    .maybeSingle();

  if (profile?.is_active === false) {
    await adminDb.from('login_security_events').insert({
      email_hash: emailHash,
      ip_hash: ctx.ipHash,
      country_code: ctx.country,
      user_agent_hash: ctx.uaHash,
      outcome: 'banned',
      risk_score: riskScore + 30,
    });
    await supabase.auth.signOut();
    return NextResponse.json(
      {
        ok: false,
        reason: 'banned',
        requireTurnstile: true,
        error: 'Account is inactive. Contact support.',
      },
      { status: 403 }
    );
  }

  // Check MFA assurance level for admin accounts
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const requiresMfa = profile?.role === 'admin' && aal?.currentLevel !== 'aal2';

  // Check whether this IP has a recent successful sign-in (within KNOWN_IP_WINDOW_DAYS)
  const knownIpWindowStart = new Date(
    nowMs - KNOWN_IP_WINDOW_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();

  const { data: knownIp } = await adminDb
    .from('login_security_events')
    .select('id')
    .eq('email_hash', emailHash)
    .eq('ip_hash', ctx.ipHash)
    .in('outcome', ['success', 'mfa_required'])
    .gte('created_at', knownIpWindowStart)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const isNewIp = !knownIp;

  await adminDb.from('login_security_events').insert({
    email_hash: emailHash,
    ip_hash: ctx.ipHash,
    country_code: ctx.country,
    user_agent_hash: ctx.uaHash,
    outcome: requiresMfa ? 'mfa_required' : 'success',
    risk_score: riskScore,
  });

  if (isNewIp && (profile?.email_notifications || profile?.telegram_notifications)) {
    const rawIp =
      req.headers.get('cf-connecting-ip') ||
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip')?.trim() ||
      'Unknown';
    const userAgent = req.headers.get('user-agent') || 'Unknown device';
    const dedupeKey = `ip-alert:${emailHash}:${ctx.ipHash}`;

    const claimed = await claimLoginAlertSlot(adminDb, dedupeKey, ALERT_DEDUPE_TTL_SECONDS);
    if (claimed) {
      after(async () => {
        await sendNewIpLoginAlert({
          email,
          ip: rawIp,
          country: ctx.country,
          userAgent,
          emailNotifications: Boolean(profile?.email_notifications),
          telegramNotifications: Boolean(profile?.telegram_notifications),
          telegramChatId: profile?.telegram_chat_id ?? null,
        });
      });
    }
  }

  return NextResponse.json({
    ok: true,
    requiresMfa,
    nextLevel: aal?.nextLevel ?? null,
    redirectTo: requiresMfa ? '/login?mfa=1&next=%2Fadmin%2Fdashboard' : null,
  });
}
