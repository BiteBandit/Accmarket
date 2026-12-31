import crypto from 'crypto';

export const COOLING_TIER_FAILURE_THRESHOLD = 10;
export const COOLING_TIER_WINDOW_MS = 15 * 60 * 1000;

export const IP_TURNSTILE_BURST_THRESHOLD = 10;
export const IP_COOLDOWN_BURST_THRESHOLD = 25;
export const IP_COOLDOWN_SECONDS = 120;

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function getClientContext(headers: Headers) {
  const ip =
    headers.get('cf-connecting-ip') ||
    headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    '0.0.0.0';
  const country =
    headers.get('cf-ipcountry') || headers.get('x-vercel-ip-country') || null;
  const ua = headers.get('user-agent') || '';
  return {
    ipHash: sha256(ip),
    country,
    uaHash: sha256(ua),
  };
}

export function computeBackoffSeconds(failedAttempts: number): number {
  if (failedAttempts < 3) return 0;
  return Math.min(900, Math.pow(2, failedAttempts - 2) * 5);
}

export const GENERIC_AUTH_ERROR =
  'Invalid email or password, or verify your email address before signing in.';
