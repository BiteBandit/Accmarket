// app/api/auth/resend-verification/route.ts
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  hashSignal,
  normalizeEmail,
} from "@/lib/security/registration-guard";
import {
  registerEmailLimit,
  registerIpLimit,
} from "@/lib/security/rate-limit";

function getClientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "unknown"
  );
}

function getDeviceHash(req: NextRequest): string {
  const ua = req.headers.get("user-agent") ?? "";
  const lang = req.headers.get("accept-language") ?? "";
  return hashSignal(`${ua}|${lang}`.slice(0, 256));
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

export async function POST(req: NextRequest) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json(
        {
          ok: false,
          error: "Server authentication configuration is incomplete.",
        },
        { status: 500 }
      );
    }

    const body = await req.json().catch(() => null);
    const rawEmail =
      body && typeof body.email === "string"
        ? body.email.trim().toLowerCase()
        : "";

    if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      return NextResponse.json(
        { ok: false, error: "Please provide a valid email address." },
        { status: 400 }
      );
    }

    const ipHash = hashSignal(getClientIp(req));
    const deviceHash = getDeviceHash(req);
    const normalizedEmail = normalizeEmail(rawEmail);
    const emailHash = hashSignal(normalizedEmail);

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const logAudit = async (
      outcome: "allowed" | "denied",
      reasons: string[],
      userId?: string | null
    ) => {
      const { error: auditError } = await supabaseAdmin
        .from("registration_audit_logs")
        .insert({
          event_type: "resend",
          outcome,
          risk_score: outcome === "denied" ? 40 : 0,
          email_hash: emailHash,
          ip_hash: ipHash,
          device_hash: deviceHash,
          user_id: userId ?? null,
          reasons,
        });

      if (auditError) {
        console.error("[auth/resend-verification] audit log failed:", {
          message: auditError.message,
          code: auditError.code,
        });
      }
    };

    // 1. Rate-limit by IP
    if (registerIpLimit) {
      try {
        const ipRes = await registerIpLimit.limit(`resend:${ipHash}`);
        if (!ipRes.success) {
          const retryAfterSec = Math.max(
            1,
            Math.ceil((ipRes.reset - Date.now()) / 1000)
          );
          await logAudit("denied", ["resend_ip_rate_limit_exceeded"]);
          return NextResponse.json(
            {
              ok: false,
              error: "Too many verification requests. Please try again later.",
              retryAfter: retryAfterSec,
            },
            { status: 429, headers: { "Retry-After": String(retryAfterSec) } }
          );
        }
      } catch (err) {
        console.error("[auth/resend-verification] IP rate limit error:", err);
      }
    }

    // 2. Rate-limit by normalized email hash
    if (registerEmailLimit) {
      try {
        const emailRes = await registerEmailLimit.limit(`resend:${emailHash}`);
        if (!emailRes.success) {
          const retryAfterSec = Math.max(
            1,
            Math.ceil((emailRes.reset - Date.now()) / 1000)
          );
          await logAudit("denied", ["resend_email_rate_limit_exceeded"]);
          return NextResponse.json(
            {
              ok: false,
              error: "Please wait before requesting another verification email.",
              retryAfter: retryAfterSec,
            },
            { status: 429, headers: { "Retry-After": String(retryAfterSec) } }
          );
        }
      } catch (err) {
        console.error("[auth/resend-verification] email rate limit error:", err);
      }
    }

    // 3. Trigger Supabase signup verification resend via public anon key
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (anonKey) {
      const supabasePublic = createClient(supabaseUrl, anonKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      const origin = getPublicOrigin(req);

      const { error } = await supabasePublic.auth.resend({
        type: "signup",
        email: rawEmail,
        options: {
          emailRedirectTo: `${origin}/auth/callback?next=/dashboard`,
        },
      });

      if (error) {
        console.error("[auth/resend-verification] supabase resend failed:", {
          message: error.message,
          code: (error as { code?: string }).code,
          status: (error as { status?: number }).status,
        });
        await logAudit("denied", ["resend_provider_error"]);
      } else {
        await logAudit("allowed", ["verification_resent"]);
      }
    } else {
      console.error(
        "[auth/resend-verification] NEXT_PUBLIC_SUPABASE_ANON_KEY is missing."
      );
      await logAudit("denied", ["missing_anon_key"]);
    }

    return NextResponse.json({
      ok: true,
      message:
        "If an unverified account exists for that email, a new verification link has been sent.",
    });
  } catch (err) {
    console.error("[auth/resend-verification] unhandled error:", err);
    return NextResponse.json(
      { ok: false, error: "Unable to process verification request." },
      { status: 500 }
    );
  }
}
