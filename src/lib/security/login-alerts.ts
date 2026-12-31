const DEFAULT_ALERT_FROM_EMAIL = 'AccMarket Security <security@accmarket.name.ng>';
const DEFAULT_APP_ORIGIN = 'https://accmarket.name.ng';
const DEFAULT_ALERT_IMAGE_URL =
  'https://cdn.phototourl.com/anon/2026-12-27-24b86ba3-afde-43b2-a95a-198263bf840a.jpg';

export interface NewIpLoginAlertParams {
  email: string;
  ip: string;
  country: string | null;
  userAgent: string;
  emailNotifications: boolean;
  telegramNotifications: boolean;
  telegramChatId: string | null;
  fromEmail?: string;
  appOrigin?: string;
  imageUrl?: string;
  knownIpWindowDays?: number;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function isRenderableEmailImageUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host !== 'localhost' && host !== '127.0.0.1' && host !== '::1';
  } catch {
    return false;
  }
}

function buildAlertHtml(d: {
  ip: string;
  location: string;
  device: string;
  timeUtc: string;
  windowDays: number;
  imageUrl: string;
}): string {
  const font = "font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";
  const rows = [
    ['Time', d.timeUtc],
    ['Location', d.location],
    ['IP address', d.ip],
    ['Device', d.device],
  ]
    .map(
      ([label, value]) => `<tr>
<td valign="top" width="96" style="${font}padding:10px 0;border-top:1px solid #dbe4f5;font-size:13px;color:#55617e;">${label}</td>
<td style="${font}padding:10px 0;border-top:1px solid #dbe4f5;font-size:14px;font-weight:600;color:#0a1a4a;word-break:break-word;">${escapeHtml(value)}</td>
</tr>`
    )
    .join('');

  const imageRow = isRenderableEmailImageUrl(d.imageUrl)
    ? `<tr><td><img src="${escapeHtml(d.imageUrl)}" width="560" alt="Security alert: a new sign-in to your account" style="display:block;width:100%;height:auto;border:0;"></td></tr>`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>New sign-in to your AccMarket account</title>
</head>
<body style="margin:0;padding:0;background:#ffffff;">
<div style="display:none;max-height:0;overflow:hidden;">Sign-in from ${escapeHtml(d.location)}. If this wasn't you, secure your account.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;">
${imageRow}
<tr><td align="center" style="padding:16px 28px 0;">
<h1 style="${font}margin:0 0 10px;font-size:28px;line-height:1.25;color:#0a1a4a;">New sign-in to your account</h1>
<p style="${font}margin:0;font-size:15px;line-height:1.6;color:#55617e;">Your account was signed in to from an IP address we haven't seen in the last ${d.windowDays} days.</p>
</td></tr>
<tr><td style="padding:24px 28px 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>
</td></tr>
<tr><td align="center" style="padding:24px 28px 8px;">
<p style="${font}margin:0;font-size:15px;font-weight:600;color:#0a1a4a;">Wasn't you? Please secure your account now.</p>
<p style="${font}margin:12px 0 0;font-size:13px;color:#55617e;">If this was you, you don't need to do anything.</p>
</td></tr>
<tr><td align="center" style="${font}padding:24px 28px;font-size:12px;color:#55617e;">AccMarket Security</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

function sanitizeDevice(userAgent: string): string {
  return userAgent.replace(/\s+/g, ' ').trim().slice(0, 120) || 'Unknown device';
}

function normalizeOrigin(origin?: string): string {
  const candidate = (origin || process.env.NEXT_PUBLIC_APP_URL || DEFAULT_APP_ORIGIN).trim();
  return candidate.replace(/\/+$/, '') || DEFAULT_APP_ORIGIN;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 5000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function sendNewIpLoginAlert(params: NewIpLoginAlertParams): Promise<void> {
  const timeUtc = `${new Date().toISOString().replace('T', ' ').slice(0, 19)} UTC`;
  const location = params.country?.trim() || 'Unknown location';
  const device = sanitizeDevice(params.userAgent);
  const windowDays = params.knownIpWindowDays ?? 30;
  const fromEmail =
    params.fromEmail?.trim() ||
    process.env.ALERT_FROM_EMAIL?.trim() ||
    DEFAULT_ALERT_FROM_EMAIL;

  // Kept for caller compatibility even though no reset link is included in the alert.
  void normalizeOrigin(params.appOrigin);

  const imageUrl =
    params.imageUrl?.trim() ||
    process.env.ALERT_IMAGE_URL?.trim() ||
    DEFAULT_ALERT_IMAGE_URL;

  const tasks: Promise<void>[] = [];

  // 1. Email alert (Resend)
  if (params.emailNotifications) {
    if (!process.env.RESEND_API_KEY) {
      console.warn('New-IP email alert skipped: missing RESEND_API_KEY');
    } else {
      tasks.push(
        (async () => {
          const res = await fetchWithTimeout('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: fromEmail,
              to: [params.email],
              subject: 'New sign-in to your AccMarket account',
              html: buildAlertHtml({
                ip: params.ip,
                location,
                device,
                timeUtc,
                windowDays,
                imageUrl,
              }),
              text: [
                'We noticed a sign-in to your AccMarket account from an IP address not seen in the last ' +
                  `${windowDays} days.`,
                '',
                `IP Address: ${params.ip}`,
                `Location: ${location}`,
                `Device: ${device}`,
                `Time: ${timeUtc}`,
                '',
                "If this was you, you can ignore this message. If this wasn't you, please secure your account now.",
              ].join('\n'),
            }),
          });

          if (!res.ok) {
            const detail = await res.text().catch(() => '');
            console.error('New-IP email alert failed:', res.status, detail);
          }
        })()
      );
    }
  }

  // 2. Telegram alert
  const chatId = params.telegramChatId?.trim();
  if (params.telegramNotifications && chatId) {
    if (!process.env.TELEGRAM_BOT_TOKEN) {
      console.warn('New-IP Telegram alert skipped: missing TELEGRAM_BOT_TOKEN');
    } else {
      const text = [
        '<b>New AccMarket Sign-In</b>',
        `IP: <code>${escapeHtml(params.ip)}</code>`,
        `Location: ${escapeHtml(location)}`,
        `Device: ${escapeHtml(device)}`,
        `Time: ${escapeHtml(timeUtc)}`,
        `Window: Not seen in ${windowDays}d`,
        '',
        "If this wasn't you, please secure your account now.",
      ].join('\n');

      tasks.push(
        (async () => {
          const res = await fetchWithTimeout(
            `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                chat_id: chatId,
                text,
                parse_mode: 'HTML',
                disable_web_page_preview: true,
              }),
            }
          );

          if (!res.ok) {
            const detail = await res.text().catch(() => '');
            console.error('New-IP Telegram alert failed:', res.status, detail);
          }
        })()
      );
    }
  }

  if (tasks.length === 0) return;
  await Promise.allSettled(tasks);
}
