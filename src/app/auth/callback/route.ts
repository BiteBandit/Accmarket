// app/auth/callback/route.ts
import { NextRequest, NextResponse, after } from "next/server";
import { cookies } from "next/headers";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { EmailOtpType } from "@supabase/supabase-js";
import { hashSignal, normalizeEmail } from "@/lib/security/registration-guard";
import { getClientContext, sha256 } from "@/lib/security/login-guard";
import { sendNewIpLoginAlert } from "@/lib/security/login-alerts";
import { addContactToResend } from "@/lib/email/resend-contacts";

type PendingCookie = {
  name: string;
  value: string;
  options?: CookieOptions;
};

const KNOWN_IP_WINDOW_DAYS = 30;
const ALERT_DEDUPE_TTL_SECONDS = 900; // 15 minutes
const NEW_USER_WINDOW_MS = 5 * 60 * 1000; // 5 minutes

const VALID_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

function getSafeNextPath(
  rawNext: string | null,
  role?: string | null
): string {
  const defaultPath = role === "admin" ? "/admin/dashboard" : "/dashboard";
  if (!rawNext || !rawNext.startsWith("/") || rawNext.startsWith("//")) {
    return defaultPath;
  }
  if (role === "admin" && rawNext === "/dashboard") {
    return "/admin/dashboard";
  }
  return rawNext;
}

function getPublicOrigin(req: NextRequest): string {
  const configured =
    process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL;
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // ignore malformed env value and fall through
    }
  }

  const forwardedHost = req.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const host = forwardedHost || req.headers.get("host")?.trim();
  const forwardedProto = req.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();

  if (host) {
    const cleanHost = host.replace(/^0\.0\.0\.0(?::|$)/, (match) =>
      match.endsWith(":") ? "localhost:" : "localhost"
    );
    const isLocal =
      cleanHost.startsWith("localhost") || cleanHost.startsWith("127.0.0.1");
    const proto = forwardedProto || (isLocal ? "http" : "https");
    return `${proto}://${cleanHost}`;
  }

  return "http://localhost:3000";
}

function buildUsernameSeed(
  email: string,
  meta?: Record<string, unknown>
): string {
  const rawName =
    (typeof meta?.preferred_username === "string" && meta.preferred_username) ||
    (typeof meta?.given_name === "string" && meta.given_name) ||
    (typeof meta?.full_name === "string" && meta.full_name) ||
    (typeof meta?.name === "string" && meta.name) ||
    email.split("@")[0] ||
    "user";

  const cleaned = rawName
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 20);

  return cleaned.length >= 3 ? cleaned : `user_${cleaned || "acc"}`;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function resolveUniqueUsername(
  supabaseAdmin: SupabaseClient<any, any, any>,
  userId: string,
  email: string,
  meta?: Record<string, unknown>
): Promise<string> {
  const base = buildUsernameSeed(email, meta);

  const { data: taken } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .eq("username", base)
    .neq("id", userId)
    .maybeSingle();

  if (!taken) {
    return base;
  }

  return `${base.slice(0, 15)}_${userId.slice(0, 4)}`;
}

async function claimLoginAlertSlot(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminDb: { from: (table: string) => any },
  dedupeKey: string,
  ttlSeconds = ALERT_DEDUPE_TTL_SECONDS
): Promise<boolean> {
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();

  await adminDb.from("login_alert_dedupes").delete().lt("expires_at", nowIso);

  const { error } = await adminDb
    .from("login_alert_dedupes")
    .insert({ dedupe_key: dedupeKey, expires_at: expiresAt });

  if (!error) return true;
  if ((error as { code?: string }).code === "23505") return false;

  console.error("[auth/callback] alert dedupe claim failed:", error);
  return true;
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const origin = getPublicOrigin(req);
  const oauthError = url.searchParams.get("error");
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const rawType = url.searchParams.get("type");
  const type =
    rawType && VALID_OTP_TYPES.has(rawType as EmailOtpType)
      ? (rawType as EmailOtpType)
      : null;
  const rawNext = url.searchParams.get("next");
  const nextPath = getSafeNextPath(rawNext);
  const isRecoveryFlow =
    type === "recovery" || nextPath.startsWith("/login?reset=1");

  const pendingCookies: PendingCookie[] = [];

  const redirectTo = (pathOrUrl: string) => {
    const target = pathOrUrl.startsWith("http")
      ? new URL(pathOrUrl)
      : new URL(pathOrUrl, origin);
    const res = NextResponse.redirect(target);

    for (const { name, value, options } of pendingCookies) {
      res.cookies.set(name, value, options);
    }

    return res;
  };

  if (oauthError && !code && !tokenHash) {
    console.error("[auth/callback] provider error:", {
      error: oauthError,
      description: url.searchParams.get("error_description"),
    });
    return redirectTo("/login?error=oauth_failed");
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !anonKey) {
    return redirectTo("/login?error=auth_config");
  }

  const cookieStore = await cookies();

  const supabase = createServerClient(supabaseUrl, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          pendingCookies.push({ name, value, options });
          try {
            cookieStore.set(name, value, options);
          } catch {
            // Route Handler cookie writes can throw if headers were already sent
          }
        });
      },
    },
  });

  let verifyError: Error | null = null;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    verifyError = error;
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    verifyError = error;
  } else {
    return redirectTo("/login?error=missing_verification_code");
  }

  if (verifyError) {
    console.error("[auth/callback] verify/exchange failed:", verifyError.message);
    return redirectTo("/login?error=verification_failed");
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return redirectTo("/login?error=session_missing");
  }

  if (!isRecoveryFlow && !user.email_confirmed_at) {
    return redirectTo("/login?unverified=1");
  }

  const provider =
    typeof user.app_metadata?.provider === "string"
      ? user.app_metadata.provider
      : "email";
  const isGoogleOAuth = provider === "google";

  let resolvedRole: string | null = null;

  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (serviceRoleKey) {
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const email = (user.email ?? "").trim().toLowerCase();
    const normalizedEmail = email ? normalizeEmail(email) : null;

    const { data: existingProfile, error: profileReadError } =
      await supabaseAdmin
        .from("profiles")
        .select(
          "id, username, role, email_normalized, is_active, email_notifications, telegram_notifications, telegram_chat_id"
        )
        .eq("id", user.id)
        .maybeSingle();

    if (profileReadError) {
      console.error("[auth/callback] profile lookup failed:", profileReadError.message);
    }

    resolvedRole = existingProfile?.role ?? null;

    if (existingProfile?.is_active === false) {
      await supabase.auth.signOut();
      const signOutRedirect = redirectTo("/login?error=account_deactivated");
      for (const { name } of pendingCookies) {
        signOutRedirect.cookies.set(name, "", { maxAge: 0, path: "/" });
      }
      return signOutRedirect;
    }

    if (!isRecoveryFlow) {
      const username =
        existingProfile?.username ||
        (await resolveUniqueUsername(
          supabaseAdmin,
          user.id,
          email,
          user.user_metadata as Record<string, unknown> | undefined
        ));

      let safeEmailNormalized = existingProfile?.email_normalized ?? null;
      if (!safeEmailNormalized && normalizedEmail) {
        const { data: conflictOwner } = await supabaseAdmin
          .from("profiles")
          .select("id")
          .eq("email_normalized", normalizedEmail)
          .neq("id", user.id)
          .maybeSingle();

        if (!conflictOwner) {
          safeEmailNormalized = normalizedEmail;
        } else {
          console.warn("[auth/callback] skipping email_normalized due to existing profile:", {
            userId: user.id,
            existingOwnerId: conflictOwner.id,
          });
        }
      }

      const { error: upsertError } = await supabaseAdmin.from("profiles").upsert(
        {
          id: user.id,
          username,
          role: existingProfile?.role || "buyer",
          email_normalized: safeEmailNormalized,
        },
        { onConflict: "id", ignoreDuplicates: false }
      );

      if (upsertError) {
        console.error("[auth/callback] profile upsert failed:", {
          userId: user.id,
          message: upsertError.message,
          code: upsertError.code,
        });
      }

      const createdAtMs = user.created_at ? Date.parse(user.created_at) : NaN;
      const isRecentlyCreated =
        Number.isFinite(createdAtMs) &&
        Date.now() - createdAtMs < NEW_USER_WINDOW_MS;

      if (isGoogleOAuth && (!existingProfile || isRecentlyCreated) && email) {
        const meta = user.user_metadata as Record<string, unknown> | undefined;
        const fullName =
          (typeof meta?.full_name === "string" && meta.full_name) ||
          (typeof meta?.name === "string" && meta.name) ||
          "";
        const nameParts = fullName.trim().split(/\s+/).filter(Boolean);
        const firstName =
          (typeof meta?.given_name === "string" && meta.given_name) ||
          nameParts[0] ||
          null;
        const lastName =
          (typeof meta?.family_name === "string" && meta.family_name) ||
          nameParts.slice(1).join(" ") ||
          null;

        after(async () => {
          try {
            await addContactToResend({
              email,
              firstName,
              lastName,
            });
          } catch (err) {
            console.error("[auth/callback] resend contact sync failed:", {
              userId: user.id,
              email,
              message: err instanceof Error ? err.message : String(err),
            });
          }
        });
      }
    }

    const ctx = getClientContext(req.headers);
    const ip =
      req.headers.get("cf-connecting-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip")?.trim() ||
      "unknown";

    const { error: auditError } = await supabaseAdmin
      .from("registration_audit_logs")
      .insert({
        event_type: isRecoveryFlow
          ? "password_recovery_callback"
          : isGoogleOAuth
            ? "oauth_login"
            : "verified",
        outcome: "allowed",
        risk_score: 0,
        email_hash: normalizedEmail ? hashSignal(normalizedEmail) : null,
        ip_hash: hashSignal(ip),
        user_id: user.id,
        reasons: [
          isRecoveryFlow
            ? "recovery_callback_verified"
            : isGoogleOAuth
              ? "google_oauth_callback"
              : "email_verified_via_callback",
        ],
      });

    if (auditError) {
      console.error("[auth/callback] audit log insert failed:", auditError.message);
    }

    if (!isRecoveryFlow && email) {
      const emailHash = sha256(email);
      const nowMs = Date.now();
      const knownIpWindowStart = new Date(
        nowMs - KNOWN_IP_WINDOW_DAYS * 24 * 60 * 60 * 1000
      ).toISOString();

      const { data: knownIp, error: knownIpError } = await supabaseAdmin
        .from("login_security_events")
        .select("id")
        .eq("email_hash", emailHash)
        .eq("ip_hash", ctx.ipHash)
        .in("outcome", ["success", "mfa_required"])
        .gte("created_at", knownIpWindowStart)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (knownIpError) {
        console.error("[auth/callback] known IP lookup failed:", knownIpError.message);
      }

      const isNewIp = !knownIp;

      const { error: loginEventError } = await supabaseAdmin
        .from("login_security_events")
        .insert({
          email_hash: emailHash,
          ip_hash: ctx.ipHash,
          country_code: ctx.country,
          user_agent_hash: ctx.uaHash,
          outcome: "success",
          risk_score: 0,
        });

      if (loginEventError) {
        console.error(
          "[auth/callback] login_security_events insert failed:",
          loginEventError.message
        );
      }

      const emailNotifications = Boolean(existingProfile?.email_notifications);
      const telegramNotifications = Boolean(existingProfile?.telegram_notifications);
      const telegramChatId = existingProfile?.telegram_chat_id ?? null;

      if (isNewIp && (emailNotifications || telegramNotifications)) {
        const userAgent = req.headers.get("user-agent") || "Unknown device";
        const dedupeKey = `ip-alert:${emailHash}:${ctx.ipHash}`;

        const claimed = await claimLoginAlertSlot(
          supabaseAdmin,
          dedupeKey,
          ALERT_DEDUPE_TTL_SECONDS
        );

        if (claimed) {
          after(async () => {
            await sendNewIpLoginAlert({
              email,
              ip,
              country: ctx.country,
              userAgent,
              emailNotifications,
              telegramNotifications,
              telegramChatId,
            });
          });
        }
      }
    }
  }

  const targetPath = getSafeNextPath(rawNext, resolvedRole);
  return redirectTo(targetPath);
}
