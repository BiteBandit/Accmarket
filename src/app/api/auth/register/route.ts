// src/app/api/auth/register/route.ts
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  DISPOSABLE_DOMAINS,
  RESERVED_DOMAINS,
  hashSignal,
  normalizeEmail,
  validatePasswordStrength,
} from "@/lib/security/registration-guard";
import {
  registerIpLimit,
  registerEmailLimit,
} from "@/lib/security/rate-limit";
import { addContactToResend } from "@/lib/email/resend-contacts";

function getClientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "unknown"
  );
}

function getDeviceSignal(req: NextRequest): string {
  const ua = req.headers.get("user-agent") ?? "";
  const lang = req.headers.get("accept-language") ?? "";
  return `${ua}|${lang}`.slice(0, 256);
}

function normalizePhoneE164(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/[\s\-()]/g, "");
  if (!cleaned) return null;
  return /^\+[1-9]\d{6,14}$/.test(cleaned) ? cleaned : null;
}

function escapeIlike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/**
 * Canonicalizes provider aliases (e.g. Gmail +tags, dots, googlemail.com)
 * on top of the project's normalizeEmail helper so alias bypasses are blocked.
 */
function canonicalizeEmailForAliasCheck(rawEmail: string): string {
  const base = normalizeEmail(rawEmail).trim().toLowerCase();
  const atIndex = base.lastIndexOf("@");
  if (atIndex <= 0) return base;

  const local = base.slice(0, atIndex);
  const rawDomain = base.slice(atIndex + 1);
  const domain = rawDomain === "googlemail.com" ? "gmail.com" : rawDomain;

  if (domain === "gmail.com") {
    const withoutPlus = local.split("+")[0] ?? local;
    const withoutDots = withoutPlus.replace(/\./g, "");
    return `${withoutDots}@${domain}`;
  }

  // For non-Gmail providers, still strip +subaddressing to prevent obvious alias farming
  const withoutPlus = local.split("+")[0] ?? local;
  return `${withoutPlus}@${domain}`;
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

  const originHeader = req.headers.get("origin")?.trim();
  if (originHeader) {
    try {
      const parsed = new URL(originHeader);
      const cleanHost =
        parsed.hostname === "0.0.0.0" ? "localhost" : parsed.hostname;
      const portPart = parsed.port ? `:${parsed.port}` : "";
      return `${parsed.protocol}//${cleanHost}${portPart}`;
    } catch {
      // ignore malformed origin header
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

function scoreRegistrationRisk(params: {
  rawEmail: string;
  canonicalEmail: string;
  ipBurstCount: number;
  hasPhone: boolean;
}) {
  let score = 0;
  const reasons: string[] = [];

  const localPart = params.rawEmail.split("@")[0] ?? "";
  if (/\d{5,}$/.test(localPart)) {
    score += 20;
    reasons.push("email_numeric_pattern");
  }

  if (params.rawEmail !== params.canonicalEmail) {
    score += 15;
    reasons.push("email_alias_format");
  }

  if (params.ipBurstCount >= 3) {
    score += 35;
    reasons.push("repeated_ip_attempts");
  } else if (params.ipBurstCount === 2) {
    score += 15;
    reasons.push("multiple_ip_attempts");
  }

  const riskTier: "low" | "medium" | "high" =
    score >= 50 ? "high" : score >= 25 ? "medium" : "low";

  return { score, riskTier, reasons };
}

export async function POST(req: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json(
      {
        ok: false,
        code: "auth_config_missing",
        field: null,
        error: "Server authentication configuration is incomplete.",
      },
      { status: 500 }
    );
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json(
      {
        ok: false,
        code: "invalid_payload",
        field: null,
        error: "Invalid request payload.",
      },
      { status: 400 }
    );
  }

  const clientIp = getClientIp(req);
  const ipHash = hashSignal(clientIp);
  const deviceHash = hashSignal(getDeviceSignal(req));
  const rawEmail = String(body.email ?? "").trim().toLowerCase();
  const canonicalEmail = rawEmail ? canonicalizeEmailForAliasCheck(rawEmail) : "";
  const emailHash = canonicalEmail ? hashSignal(canonicalEmail) : null;

  const logAudit = async (entry: {
    event_type: string;
    outcome: "allowed" | "medium_risk" | "high_risk" | "denied";
    risk_score?: number;
    user_id?: string | null;
    phone_hash?: string | null;
    reasons?: string[];
  }) => {
    try {
      const { error: auditError } = await supabaseAdmin
        .from("registration_audit_logs")
        .insert({
          event_type: entry.event_type,
          outcome: entry.outcome,
          risk_score: entry.risk_score ?? 0,
          email_hash: emailHash,
          ip_hash: ipHash,
          device_hash: deviceHash,
          phone_hash: entry.phone_hash ?? null,
          user_id: entry.user_id ?? null,
          reasons: entry.reasons ?? [],
        });

      if (auditError) {
        console.error("[auth/register] audit log failed:", {
          message: auditError.message,
          code: auditError.code,
        });
      }
    } catch (err) {
      console.error("[auth/register] audit log threw:", err);
    }
  };

  // 1. Honeypot check (silent success to avoid tipping off bots)
  if (typeof body.website === "string" && body.website.trim().length > 0) {
    await logAudit({
      event_type: "blocked",
      outcome: "denied",
      risk_score: 100,
      reasons: ["honeypot_triggered"],
    });
    return NextResponse.json({
      ok: true,
      verificationRequired: true,
      message: "Check your email to verify your account.",
    });
  }

  // 2. IP rate limiting. Never silently bypass this protection when Redis
  // is unconfigured or unavailable: fail closed with 503 instead.
  let ipBurstCount = 0;
  if (!registerIpLimit) {
    console.error("[auth/register] IP rate limiter is not configured.");
    return NextResponse.json(
      {
        ok: false,
        code: "rate_limit_unavailable",
        field: null,
        error: "Registration is temporarily unavailable. Please try again shortly.",
      },
      { status: 503, headers: { "Retry-After": "30" } }
    );
  }

  try {
    console.info("[auth/register] IP rate limit check started", {
      ipHash,
      local: req.nextUrl.hostname === "localhost" ||
        req.nextUrl.hostname === "127.0.0.1",
    });

    const ipRes = await registerIpLimit.limit(ipHash);
    ipBurstCount = Math.max(0, 5 - ipRes.remaining);

    console.info("[auth/register] IP rate limit result", {
      success: ipRes.success,
      remaining: ipRes.remaining,
      reset: ipRes.reset,
    });

    if (!ipRes.success) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((ipRes.reset - Date.now()) / 1000)
      );
      await logAudit({
        event_type: "blocked",
        outcome: "denied",
        risk_score: 60,
        reasons: ["ip_rate_limit_exceeded"],
      });
      return NextResponse.json(
        {
          ok: false,
          code: "ip_rate_limited",
          field: null,
          error: "Too many registration attempts. Please try again later.",
          retryAfter: retryAfterSec,
        },
        {
          status: 429,
          headers: { "Retry-After": String(retryAfterSec) },
        }
      );
    }
  } catch (err) {
    console.error("[auth/register] IP rate limit error:", err);
    return NextResponse.json(
      {
        ok: false,
        code: "rate_limit_unavailable",
        field: null,
        error: "Registration is temporarily unavailable. Please try again shortly.",
      },
      { status: 503, headers: { "Retry-After": "30" } }
    );
  }

  // 3. Basic email + display name validation
  const displayName = String(body.displayName ?? "").trim();
  const normalizedDisplayName = displayName.replace(/\s+/g, " ").trim();
  const escapedDisplayName = escapeIlike(normalizedDisplayName);
  const quotedDisplayName = `"${normalizedDisplayName.replace(/"/g, '\\"')}"`;

  if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
    return NextResponse.json(
      {
        ok: false,
        code: "invalid_email",
        field: "email",
        error: "Please enter a valid email address.",
      },
      { status: 400 }
    );
  }
  if (normalizedDisplayName.length < 2 || normalizedDisplayName.length > 50) {
    return NextResponse.json(
      {
        ok: false,
        code: "invalid_display_name",
        field: "displayName",
        error: "Display name must be between 2 and 50 characters.",
      },
      { status: 400 }
    );
  }

  // 4. Email rate limiting. Treat missing configuration or Redis errors as
  // temporary service failures rather than allowing registration unthrottled.
  if (!registerEmailLimit) {
    console.error("[auth/register] Email rate limiter is not configured.");
    return NextResponse.json(
      {
        ok: false,
        code: "rate_limit_unavailable",
        field: null,
        error: "Registration is temporarily unavailable. Please try again shortly.",
      },
      { status: 503, headers: { "Retry-After": "30" } }
    );
  }

  if (emailHash) {
    try {
      const emailRes = await registerEmailLimit.limit(emailHash);
      console.info("[auth/register] Email rate limit result", {
        success: emailRes.success,
        remaining: emailRes.remaining,
        reset: emailRes.reset,
      });

      if (!emailRes.success) {
        const retryAfterSec = Math.max(
          1,
          Math.ceil((emailRes.reset - Date.now()) / 1000)
        );
        await logAudit({
          event_type: "blocked",
          outcome: "denied",
          risk_score: 40,
          reasons: ["email_rate_limit_exceeded"],
        });
        return NextResponse.json(
          {
            ok: false,
            code: "email_rate_limited",
            field: "email",
            error:
              "Too many attempts for this email. Please wait before retrying.",
            retryAfter: retryAfterSec,
          },
          {
            status: 429,
            headers: { "Retry-After": String(retryAfterSec) },
          }
        );
      }
    } catch (err) {
      console.error("[auth/register] email rate limit error:", err);
      return NextResponse.json(
        {
          ok: false,
          code: "rate_limit_unavailable",
          field: "email",
          error: "Registration is temporarily unavailable. Please try again shortly.",
        },
        { status: 503, headers: { "Retry-After": "30" } }
      );
    }
  }

  // 5. Server-side Cloudflare Turnstile verification
  const turnstileSecret = process.env.TURNSTILE_SECRET_KEY;
  if (turnstileSecret) {
    const turnstileToken = String(body.turnstileToken ?? "");
    if (!turnstileToken) {
      return NextResponse.json(
        {
          ok: false,
          code: "turnstile_missing",
          field: "turnstile",
          error: "Please complete the security verification.",
        },
        { status: 400 }
      );
    }

    let turnstileJson: { success?: boolean; "error-codes"?: string[] } = {};
    try {
      const turnstileRes = await fetch(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          signal: AbortSignal.timeout(8000),
          body: new URLSearchParams({
            secret: turnstileSecret,
            response: turnstileToken,
            remoteip: clientIp === "unknown" ? "" : clientIp,
          }),
        }
      );
      turnstileJson = (await turnstileRes.json().catch(() => ({}))) as {
        success?: boolean;
        "error-codes"?: string[];
      };
    } catch {
      await logAudit({
        event_type: "blocked",
        outcome: "denied",
        risk_score: 20,
        reasons: ["turnstile_timeout"],
      });
      return NextResponse.json(
        {
          ok: false,
          code: "turnstile_timeout",
          field: "turnstile",
          error:
            "Security verification timed out. Please try submitting again.",
        },
        { status: 408 }
      );
    }

    if (!turnstileJson.success) {
      await logAudit({
        event_type: "blocked",
        outcome: "denied",
        risk_score: 50,
        reasons: ["turnstile_failed"],
      });
      return NextResponse.json(
        {
          ok: false,
          code: "turnstile_failed",
          field: "turnstile",
          error: "Security verification failed. Please try again.",
        },
        { status: 400 }
      );
    }
  }

  // 6. Reserved & disposable domain checks (check both raw and canonical domain)
  const rawDomain = rawEmail.split("@")[1] ?? "";
  const canonicalDomain = canonicalEmail.split("@")[1] ?? "";
  const domainsToCheck = new Set([rawDomain, canonicalDomain].filter(Boolean));

  for (const domain of domainsToCheck) {
    if (RESERVED_DOMAINS.has(domain)) {
      await logAudit({
        event_type: "blocked",
        outcome: "denied",
        risk_score: 80,
        reasons: ["reserved_domain"],
      });
      return NextResponse.json(
        {
          ok: false,
          code: "reserved_domain",
          field: "email",
          error: "Reserved internal domains require administrator provisioning.",
        },
        { status: 403 }
      );
    }
    if (DISPOSABLE_DOMAINS.has(domain)) {
      await logAudit({
        event_type: "blocked",
        outcome: "denied",
        risk_score: 70,
        reasons: ["disposable_domain"],
      });
      return NextResponse.json(
        {
          ok: false,
          code: "disposable_domain",
          field: "email",
          error: "Disposable email addresses are not allowed.",
        },
        { status: 400 }
      );
    }
  }

  // 7. Password strength validation
  const password = String(body.password ?? "");
  const pwCheck = validatePasswordStrength(password);
  if (!pwCheck.ok) {
    return NextResponse.json(
      {
        ok: false,
        code: "weak_password",
        field: "password",
        error: pwCheck.reason,
      },
      { status: 400 }
    );
  }

  // 8. Optional phone E.164 normalization
  const phoneE164 = normalizePhoneE164(body.phone);
  const phoneHash = phoneE164 ? hashSignal(phoneE164) : null;
  if (body.phone && String(body.phone).trim().length > 0 && !phoneE164) {
    return NextResponse.json(
      {
        ok: false,
        code: "invalid_phone",
        field: "phone",
        error:
          "Enter phone number in international format (e.g. +2348012345678).",
      },
      { status: 400 }
    );
  }

  // 9. Duplicate canonical/normalized email check (catches +aliases, dots, googlemail.com)
  const candidateKeys = Array.from(
    new Set([canonicalEmail, normalizeEmail(rawEmail), rawEmail].filter(Boolean))
  );

  const { data: existingProfile, error: emailLookupError } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .in("email_normalized", candidateKeys)
    .limit(1)
    .maybeSingle();

  if (emailLookupError) {
    console.error("[auth/register] email lookup failed:", emailLookupError);
  }

  if (existingProfile) {
    await logAudit({
      event_type: "attempt",
      outcome: "denied",
      phone_hash: phoneHash,
      reasons: ["duplicate_email", "email_alias_blocked"],
    });
    return NextResponse.json(
      {
        ok: false,
        code: "duplicate_email",
        field: "email",
        error:
          "An account with this email address (or an alias of it) already exists.",
      },
      { status: 409 }
    );
  }

  // 9b. Duplicate display name / username check (exact + case-insensitive)
  let existingUsername: { id: string } | null = null;

  const { data: exactUsername, error: exactUsernameError } =
    await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("username", normalizedDisplayName)
      .limit(1)
      .maybeSingle();

  if (exactUsernameError) {
    console.error(
      "[auth/register] exact username lookup failed:",
      exactUsernameError
    );
  }

  existingUsername = exactUsername ?? null;

  if (!existingUsername) {
    const { data: caseUsername, error: caseUsernameError } =
      await supabaseAdmin
        .from("profiles")
        .select("id")
        .ilike("username", escapedDisplayName)
        .limit(1)
        .maybeSingle();

    if (caseUsernameError) {
      console.error(
        "[auth/register] case-insensitive username lookup failed:",
        caseUsernameError
      );
    }

    existingUsername = caseUsername ?? null;
  }

  if (existingUsername) {
    await logAudit({
      event_type: "attempt",
      outcome: "denied",
      phone_hash: phoneHash,
      reasons: ["duplicate_display_name"],
    });
    return NextResponse.json(
      {
        ok: false,
        code: "duplicate_display_name",
        field: "displayName",
        error: `The display name "${normalizedDisplayName}" is already taken. Please choose another one.`,
      },
      { status: 409 }
    );
  }

  // 10. Risk scoring (never trust client-supplied role/trust/balance/kyc)
  const { score, riskTier, reasons } = scoreRegistrationRisk({
    rawEmail,
    canonicalEmail,
    ipBurstCount,
    hasPhone: Boolean(phoneE164),
  });

  if (riskTier === "high") {
    await logAudit({
      event_type: "blocked",
      outcome: "high_risk",
      risk_score: score,
      phone_hash: phoneHash,
      reasons,
    });
    return NextResponse.json(
      {
        ok: false,
        code: "high_risk_blocked",
        field: null,
        error:
          "We could not complete registration right now. Please try again later or contact support.",
      },
      { status: 403 }
    );
  }

  // 11. Provision user safely via Supabase Auth (default role = buyer, unverified email)
  const { data: created, error: createError } =
    await supabaseAdmin.auth.admin.createUser({
      email: rawEmail,
      password,
      email_confirm: false,
      user_metadata: {
        display_name: normalizedDisplayName,
        username: normalizedDisplayName,
        role: "buyer",
      },
    });

  if (createError || !created.user) {
    const authErr = createError as
      | { message?: string; code?: string; status?: number }
      | null;
    const rawErr = `${authErr?.message ?? ""} ${authErr?.code ?? ""}`.toLowerCase();

    console.error("[auth/register] createUser failed:", {
      message: authErr?.message,
      code: authErr?.code,
      status: authErr?.status,
      userId: created?.user?.id ?? null,
    });

    const isPasswordError =
      rawErr.includes("password") || rawErr.includes("weak_password");

    const isRateLimitError =
      authErr?.status === 429 ||
      rawErr.includes("rate limit") ||
      rawErr.includes("over_request_rate_limit");

    let conflictSource: "username" | "email" | null =
      rawErr.includes("username") ||
      rawErr.includes("display_name") ||
      rawErr.includes("profiles_username")
        ? "username"
        : rawErr.includes("already been registered") ||
            rawErr.includes("email_exists") ||
            rawErr.includes("email_address_not_authorized") ||
            rawErr.includes("email_normalized") ||
            rawErr.includes("users_email")
          ? "email"
          : null;

      // Supabase masks Postgres trigger failures as "Database error creating new user".
    if (!conflictSource && rawErr.includes("database error creating new user")) {
      const [{ data: usernameMatch }, { data: emailMatch }] = await Promise.all([
        supabaseAdmin
          .from("profiles")
          .select("id")
          .or(
            `username.eq.${quotedDisplayName},username.ilike.${escapedDisplayName}`
          )
          .limit(1)
          .maybeSingle(),
        supabaseAdmin
          .from("profiles")
          .select("id")
          .in("email_normalized", candidateKeys)
          .limit(1)
          .maybeSingle(),
      ]);

      if (usernameMatch) {
        conflictSource = "username";
      } else if (emailMatch) {
        conflictSource = "email";
      }
    }

    const auditReason =
      conflictSource === "username"
        ? "duplicate_display_name"
        : conflictSource === "email"
          ? "duplicate_email"
          : isPasswordError
            ? "weak_password"
            : isRateLimitError
              ? "auth_rate_limited"
              : "supabase_create_failed";

    await logAudit({
      event_type: "attempt",
      outcome: "denied",
      risk_score: score,
      phone_hash: phoneHash,
      reasons: [...reasons, auditReason],
    });

    if (conflictSource === "username") {
      return NextResponse.json(
        {
          ok: false,
          code: "duplicate_display_name",
          field: "displayName",
          error: `The display name "${normalizedDisplayName}" is already taken. Please choose another one.`,
        },
        { status: 409 }
      );
    }

    if (conflictSource === "email") {
      return NextResponse.json(
        {
          ok: false,
          code: "duplicate_email",
          field: "email",
          error:
            "An account with this email address (or an alias of it) already exists.",
        },
        { status: 409 }
      );
    }

    if (isPasswordError) {
      return NextResponse.json(
        {
          ok: false,
          code: "weak_password",
          field: "password",
          error:
            authErr?.message || "Password does not meet security requirements.",
        },
        { status: 400 }
      );
    }

    if (isRateLimitError) {
      return NextResponse.json(
        {
          ok: false,
          code: "auth_rate_limited",
          field: null,
          error:
            "Too many account creation requests. Please wait a moment and try again.",
        },
        { status: 429 }
      );
    }

    const isDev = process.env.NODE_ENV !== "production";
    const status =
      authErr?.status && authErr.status >= 400 && authErr.status < 500
        ? authErr.status
        : 400;

    return NextResponse.json(
      {
        ok: false,
        code: authErr?.code || "create_user_failed",
        field: null,
        error: isDev
          ? authErr?.message ||
            "Account creation failed in Supabase Auth (check DB trigger/logs)."
          : "Unable to create account right now. Please try again.",
      },
      { status }
    );
  }

  const userId = created.user.id;

  // 12. Harden profile row & enforce unique canonical email (rollback on race)
  let profileUpdateError: { message: string; code?: string } | null = null;
  try {
    const result = await supabaseAdmin
      .from("profiles")
      .update({
        email_normalized: canonicalEmail,
        phone_e164: phoneE164,
        phone_verified: false,
        risk_score: score,
        risk_tier: riskTier,
        requires_admin_review: riskTier === "medium",
      })
      .eq("id", userId);
    profileUpdateError = result.error;
  } catch (err) {
    console.error("[auth/register] profile update threw:", { userId, err });
    profileUpdateError = {
      message: err instanceof Error ? err.message : "Unknown profile update error",
    };
  }

  if (profileUpdateError) {
    console.error("[auth/register] profile update failed:", {
      userId,
      message: profileUpdateError.message,
      code: profileUpdateError.code,
    });

    if (profileUpdateError.code === "23505") {
      await supabaseAdmin.auth.admin.deleteUser(userId);
      const errText = `${profileUpdateError.message ?? ""} ${
        (profileUpdateError as { details?: string }).details ?? ""
      }`.toLowerCase();
      const isUsernameRace =
        errText.includes("username") || errText.includes("profiles_username");

      await logAudit({
        event_type: "attempt",
        outcome: "denied",
        risk_score: score,
        phone_hash: phoneHash,
        reasons: [
          ...reasons,
          isUsernameRace ? "duplicate_display_name" : "duplicate_email",
          "race_conflict",
        ],
      });

      return NextResponse.json(
        isUsernameRace
          ? {
              ok: false,
              code: "duplicate_display_name",
              field: "displayName",
              error: `The display name "${normalizedDisplayName}" is already taken. Please choose another one.`,
            }
          : {
              ok: false,
              code: "duplicate_email",
              field: "email",
              error:
                "An account with this email address (or an alias of it) already exists.",
            },
        { status: 409 }
      );
    }
  }

  // 12b. Resend contact sync is best-effort; it must not fail registration.
  const nameParts = normalizedDisplayName.split(/\s+/).filter(Boolean);
  try {
    await addContactToResend({
      email: rawEmail,
      firstName: nameParts[0] ?? null,
      lastName: nameParts.slice(1).join(" ") || null,
    });
  } catch (err) {
    console.error("[auth/register] Resend contact sync failed:", {
      userId,
      error: err instanceof Error ? err.message : err,
    });
  }

  // Send the verification email on a best-effort basis.
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let emailSent = false;

  if (!anonKey) {
    console.error("[auth/register] NEXT_PUBLIC_SUPABASE_ANON_KEY is missing.");
  } else {
    try {
      const supabasePublic = createClient(supabaseUrl, anonKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const origin = getPublicOrigin(req);
      const { error: resendError } = await supabasePublic.auth.resend({
        type: "signup",
        email: rawEmail,
        options: {
          emailRedirectTo: `${origin}/auth/callback?next=/dashboard`,
        },
      });

      if (resendError) {
        console.error("[auth/register] initial verification resend failed:", {
          userId,
          message: resendError.message,
          code: (resendError as { code?: string }).code,
          status: (resendError as { status?: number }).status,
        });
      } else {
        emailSent = true;
      }
    } catch (err) {
      console.error("[auth/register] initial verification resend threw:", {
        userId,
        error: err instanceof Error ? err.message : err,
      });
    }
  }

  if (riskTier === "medium") {
    try {
      const { error: riskEventError } = await supabaseAdmin
        .from("registration_risk_events")
        .insert({
          user_id: userId,
          risk_score: score,
          risk_tier: riskTier,
          signals: { ip_burst_count: ipBurstCount },
          explanation: `Flagged during registration: ${reasons.join(", ")}`,
          status: "open",
        });

      if (riskEventError) {
        console.error("[auth/register] risk event insert failed:", {
          userId,
          message: riskEventError.message,
          code: riskEventError.code,
        });
      }
    } catch (err) {
      console.error("[auth/register] risk event insert threw:", {
        userId,
        error: err instanceof Error ? err.message : err,
      });
    }
  }

  await logAudit({
    event_type: "created",
    outcome: riskTier === "medium" ? "medium_risk" : "allowed",
    risk_score: score,
    user_id: userId,
    phone_hash: phoneHash,
    reasons: [
      ...reasons,
      emailSent ? "verification_email_sent" : "verification_email_failed",
    ],
  });

  return NextResponse.json(
    {
      ok: true,
      verificationRequired: true,
      emailSent,
      message: emailSent
        ? "Account created. Check your email to verify your address before accessing marketplace features."
        : "Account created, but we could not send the verification email automatically. Use Resend verification email.",
    },
    { status: 201 }
  );
} 