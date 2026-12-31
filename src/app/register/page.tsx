"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          callback?: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
          theme?: "light" | "dark" | "auto";
        }
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId?: string) => void;
    };
  }
}

const TURNSTILE_SCRIPT_ID = "cf-turnstile-script";
const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

function getPasswordStrength(password: string) {
  let score = 0;
  if (password.length >= 10) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  if (!password) return { score: 0, label: "", barClass: "bg-neutral-200" };
  if (score <= 1) return { score: 1, label: "Weak", barClass: "bg-red-500" };
  if (score === 2) return { score: 2, label: "Fair", barClass: "bg-amber-500" };
  if (score === 3) return { score: 3, label: "Good", barClass: "bg-blue-600" };
  return { score: 4, label: "Strong", barClass: "bg-emerald-500" };
}

export default function RegisterPage() {
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [pendingEmail, setPendingEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Honeypot field (must stay empty for genuine users)
  const [website, setWebsite] = useState("");

  // Cloudflare Turnstile
  const [turnstileToken, setTurnstileToken] = useState("");
  const turnstileContainerRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);

  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [verificationPending, setVerificationPending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const submittingRef = useRef(false);

  const strength = getPasswordStrength(password);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const resetTurnstile = useCallback(() => {
    setTurnstileToken("");
    if (window.turnstile && turnstileWidgetIdRef.current) {
      try {
        window.turnstile.reset(turnstileWidgetIdRef.current);
      } catch {
        // Ignore widget reset errors
      }
    }
  }, []);

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || verificationPending) return;
    let cancelled = false;

    const renderWidget = () => {
      if (
        cancelled ||
        !turnstileContainerRef.current ||
        !window.turnstile ||
        turnstileWidgetIdRef.current
      ) {
        return;
      }

      turnstileWidgetIdRef.current = window.turnstile.render(
        turnstileContainerRef.current,
        {
          sitekey: TURNSTILE_SITE_KEY,
          theme: "light",
          callback: (token: string) => {
            if (!cancelled) {
              setTurnstileToken(token);
              setErrorMsg("");
            }
          },
          "expired-callback": () => {
            if (!cancelled) setTurnstileToken("");
          },
          "error-callback": () => {
            if (!cancelled) {
              setTurnstileToken("");
              setErrorMsg(
                "Security check could not load. Please refresh or try again."
              );
            }
          },
        }
      );
    };

    const existingScript = document.getElementById(
      TURNSTILE_SCRIPT_ID
    ) as HTMLScriptElement | null;

    if (window.turnstile) {
      renderWidget();
    } else if (!existingScript) {
      const script = document.createElement("script");
      script.id = TURNSTILE_SCRIPT_ID;
      script.src =
        "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.onload = renderWidget;
      document.head.appendChild(script);
    } else {
      existingScript.addEventListener("load", renderWidget, { once: true });
    }

    return () => {
      cancelled = true;
      if (window.turnstile && turnstileWidgetIdRef.current) {
        try {
          window.turnstile.remove(turnstileWidgetIdRef.current);
        } catch {
          // Ignore cleanup errors
        }
        turnstileWidgetIdRef.current = null;
      }
    };
  }, [verificationPending]);

  const handleGoogleSignUp = async () => {
    if (googleLoading || loading) return;
    setErrorMsg("");
    setSuccessMsg("");
    setGoogleLoading(true);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
        },
      });
      if (error) {
        setErrorMsg(error.message || "Unable to start Google sign-up.");
        setGoogleLoading(false);
      }
    } catch {
      setErrorMsg("Unable to start Google sign-up.");
      setGoogleLoading(false);
    }
  };

  const handleResendVerification = async () => {
    const targetEmail = (pendingEmail || email).trim().toLowerCase();
    if (!targetEmail || resendLoading || resendCooldown > 0) return;

    setResendLoading(true);
    setErrorMsg("");
    setSuccessMsg("");

    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email: targetEmail }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        message?: string;
        retryAfter?: number;
      };

      const retryAfterHeader = Number(res.headers.get("Retry-After"));
      const retryAfter =
        typeof data.retryAfter === "number" && data.retryAfter > 0
          ? data.retryAfter
          : Number.isFinite(retryAfterHeader) && retryAfterHeader > 0
            ? retryAfterHeader
            : 60;

      if (!res.ok || data.ok === false) {
        if (res.status === 429 || data.retryAfter) {
          setResendCooldown(retryAfter);
        }
        setErrorMsg(
          data.error || "Unable to resend verification email right now."
        );
        return;
      }

      setResendCooldown(retryAfter);
      setSuccessMsg(
        data.message ||
          "If an unverified account exists for that email, a new verification link has been sent."
      );
    } catch {
      setErrorMsg("Unable to resend verification email right now.");
    } finally {
      setResendLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || googleLoading || submittingRef.current) return;

    setErrorMsg("");
    setSuccessMsg("");

    const cleanName = displayName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim();

    if (cleanName.length < 2) {
      setErrorMsg("Please enter a display name with at least 2 characters.");
      return;
    }

    if (password.length < 10) {
      setErrorMsg("Password must be at least 10 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }

    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setErrorMsg("Please complete the security verification challenge.");
      return;
    }

    submittingRef.current = true;
    setLoading(true);

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          displayName: cleanName,
          email: cleanEmail,
          phone: cleanPhone || undefined,
          password,
          website,
          turnstileToken: turnstileToken || undefined,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        message?: string;
        emailSent?: boolean;
        verificationRequired?: boolean;
      };

      if (!res.ok || !data.ok) {
        resetTurnstile();
        setErrorMsg(data.error || "Unable to create account. Please try again.");
        return;
      }

      setPendingEmail(cleanEmail);
      setVerificationPending(true);
      setResendCooldown(data.emailSent === false ? 0 : 60);
      setSuccessMsg(
        data.message ||
          (data.emailSent === false
            ? "Account created, but the verification email could not be sent yet. Tap Resend verification email."
            : "Account created. Please verify your email address before signing in.")
      );
    } catch {
      resetTurnstile();
      setErrorMsg("An unexpected error occurred. Please try again.");
    } finally {
      setLoading(false);
      submittingRef.current = false;
    }
  };

  const handleResetForm = () => {
    setVerificationPending(false);
    setPendingEmail("");
    setErrorMsg("");
    setSuccessMsg("");
    setResendCooldown(0);
    resetTurnstile();
  };

  return (
    <div className="accmarket-grid min-h-screen bg-[#fdfdfc] text-[#111111]">
      <div className="flex min-h-screen flex-col">
        {/* Clean Sticky Header */}
        <header className="sticky top-0 z-30 border-b border-black/[0.06] bg-white/90 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:h-[72px] sm:px-6 lg:px-8">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 transition hover:opacity-85"
            >
              <Image
                src="/images/logo.png"
                alt="AccMarket"
                width={136}
                height={38}
                className="h-8 w-auto object-contain sm:h-9"
                priority
              />
            </Link>

            <nav className="flex items-center gap-2 sm:gap-3">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-neutral-600 transition hover:bg-black/[0.04] hover:text-[#111111] sm:px-3.5 sm:py-2"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="h-3.5 w-3.5"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M19 12H5M12 19l-7-7 7-7" />
                </svg>
                Back to home
              </Link>
              <Link
                href="/login"
                className="hidden rounded-full border border-black/15 bg-white px-4 py-2 text-xs font-semibold text-[#111111] shadow-xs transition hover:border-black/30 hover:bg-neutral-50 sm:inline-flex"
              >
                Sign in
              </Link>
            </nav>
          </div>
        </header>

        {/* Main Content */}
        <main className="mx-auto flex w-full max-w-6xl flex-1 items-center justify-center px-3.5 py-5 sm:px-6 sm:py-10 lg:px-8 lg:py-12">
          <div className="grid w-full items-center gap-8 lg:grid-cols-12 lg:gap-12 xl:gap-16">
            {/* Left Illustration + Headline Column */}
            <div className="hidden lg:col-span-7 lg:flex lg:flex-col lg:items-start">
              <div className="w-full max-w-lg">
                <div className="mb-8 w-full max-w-[440px]">
                  <Image
                    src="/images/register-illustration.webp"
                    alt="Create your AccMarket account securely"
                    width={520}
                    height={380}
                    className="h-auto w-full object-contain"
                    priority
                  />
                </div>

                <h1 className="text-4xl font-black leading-[1.1] tracking-[-0.035em] text-[#111111] xl:text-[2.75rem]">
                  Start trading in a
                  <br />
                  trusted marketplace.
                </h1>

                <p className="mt-4 max-w-md text-[15px] leading-7 text-neutral-600">
                  Create your AccMarket account to list or acquire digital assets
                  with protected settlements and reputation tracking.
                </p>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <div className="inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-white px-4 py-2 text-xs font-semibold text-[#111111] shadow-xs">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        className="h-3.5 w-3.5"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M12 3 19 6v5c0 4.6-2.8 8.1-7 10-4.2-1.9-7-5.4-7-10V6l7-3Z" />
                        <path d="m9 12 2 2 4-4" />
                      </svg>
                    </span>
                    Escrow-Supported
                  </div>

                  <div className="inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-white px-4 py-2 text-xs font-semibold text-[#111111] shadow-xs">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        className="h-3.5 w-3.5"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <rect x="4" y="10" width="16" height="11" rx="2" />
                        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                      </svg>
                    </span>
                    Account Security
                  </div>
                </div>
              </div>
            </div>

            {/* Right Registration / Verification Card */}
            <div className="mx-auto w-full max-w-[440px] lg:col-span-5 lg:ml-auto lg:mr-0">
              <div className="mx-auto mb-3 w-48 sm:mb-4 sm:w-64 lg:hidden">
                <Image
                  src="/images/register-illustration.webp"
                  alt="Create your AccMarket account"
                  width={320}
                  height={230}
                  className="h-auto w-full object-contain"
                  priority
                />
              </div>

              <div className="rounded-3xl border border-black/[0.08] bg-white p-5 shadow-[0_20px_50px_-24px_rgba(17,17,17,0.1)] sm:p-8 lg:p-9">
                <div className="mb-6 text-center">
                  <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-black/[0.06] bg-neutral-50 px-3 py-1 text-[11px] font-medium tracking-wide text-neutral-600">
                    <span
                      className={[
                        "h-1.5 w-1.5 rounded-full transition-colors",
                        verificationPending ? "bg-emerald-500" : "bg-blue-600",
                      ].join(" ")}
                    />
                    {verificationPending ? "Email Verification" : "New Account"}
                  </div>

                  <h2 className="font-serif text-[1.85rem] font-normal leading-[1.15] tracking-[-0.02em] text-[#111111] sm:text-[2.25rem]">
                    {verificationPending ? "Check your inbox" : "Create account"}
                  </h2>
                  {verificationPending && (
                    <p className="mx-auto mt-2 max-w-[32ch] text-[13.5px] leading-relaxed text-neutral-500">
                      Verify your email address before accessing marketplace
                      features.
                    </p>
                  )}
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium leading-5 text-red-700"
                  >
                    {errorMsg}
                  </div>
                )}

                {successMsg && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium leading-5 text-emerald-800"
                  >
                    {successMsg}
                  </div>
                )}

                {verificationPending ? (
                  <div className="space-y-3.5">
                    <div className="rounded-2xl border border-black/[0.08] bg-[#fdfdfc] p-4 text-xs leading-6 text-neutral-600">
                      Verification target:{" "}
                      <strong className="text-[#111111]">{pendingEmail}</strong>
                      . Once verified, sign in to continue.
                    </div>

                    <button
                      type="button"
                      onClick={handleResendVerification}
                      disabled={resendLoading || resendCooldown > 0}
                      className="flex h-12 w-full items-center justify-center rounded-xl bg-[#071943] px-5 text-sm font-bold text-white shadow-xs transition hover:bg-[#0e2660] disabled:cursor-not-allowed disabled:opacity-50 touch-manipulation"
                    >
                      {resendLoading
                        ? "Sending..."
                        : resendCooldown > 0
                          ? `Resend in ${resendCooldown}s`
                          : "Resend verification email"}
                    </button>

                    <Link
                      href="/login?unverified=1"
                      className="flex h-11 w-full items-center justify-center rounded-xl border border-black/12 bg-white text-sm font-semibold text-[#111111] transition hover:border-black/25 hover:bg-neutral-50"
                    >
                      Go to sign in
                    </Link>

                    <button
                      type="button"
                      onClick={handleResetForm}
                      className="w-full py-1.5 text-xs font-semibold text-neutral-500 transition hover:text-[#111111]"
                    >
                             Use a different email
                    </button>
                  </div>
                ) : (
                  <>
                    <form onSubmit={handleRegister} className="space-y-3.5">
                      {/* Honeypot field for automated bots */}
                      <div className="hidden" aria-hidden="true">
                        <label htmlFor="website">Website</label>
                        <input
                          id="website"
                          name="website"
                          type="text"
                          tabIndex={-1}
                          autoComplete="off"
                          value={website}
                          onChange={(e) => setWebsite(e.target.value)}
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="displayName"
                          className="mb-1.5 block text-xs font-semibold text-neutral-800"
                        >
                          Display name
                        </label>
                        <input
                          id="displayName"
                          name="displayName"
                          type="text"
                          required
                          minLength={2}
                          maxLength={50}
                          autoComplete="name"
                          disabled={loading || googleLoading}
                          placeholder="Enter your display name"
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          className="h-12 w-full rounded-xl border border-black/10 bg-[#fdfdfc] px-4 text-sm text-[#111111] outline-none transition placeholder:text-neutral-400 hover:border-black/20 focus:border-[#071943] focus:bg-white focus:ring-4 focus:ring-blue-950/[0.06] disabled:bg-neutral-100"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="email"
                          className="mb-1.5 block text-xs font-semibold text-neutral-800"
                        >
                          Email address
                        </label>
                        <input
                          id="email"
                          name="email"
                          type="email"
                          required
                          autoComplete="email"
                          inputMode="email"
                          disabled={loading || googleLoading}
                          placeholder="you@example.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="h-12 w-full rounded-xl border border-black/10 bg-[#fdfdfc] px-4 text-sm text-[#111111] outline-none transition placeholder:text-neutral-400 hover:border-black/20 focus:border-[#071943] focus:bg-white focus:ring-4 focus:ring-blue-950/[0.06] disabled:bg-neutral-100"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="phone"
                          className="mb-1.5 block text-xs font-semibold text-neutral-800"
                        >
                          Phone number{" "}
                          <span className="font-normal text-neutral-400">
                            (optional, E.164)
                          </span>
                        </label>
                        <input
                          id="phone"
                          name="phone"
                          type="tel"
                          autoComplete="tel"
                          disabled={loading || googleLoading}
                          placeholder="+2348012345678"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          className="h-12 w-full rounded-xl border border-black/10 bg-[#fdfdfc] px-4 text-sm text-[#111111] outline-none transition placeholder:text-neutral-400 hover:border-black/20 focus:border-[#071943] focus:bg-white focus:ring-4 focus:ring-blue-950/[0.06] disabled:bg-neutral-100"
                        />
                        <p className="mt-1 text-[11px] text-neutral-500">
                          Unverified phone numbers do not count as identity
                          proof.
                        </p>
                      </div>

                      <div>
                        <label
                          htmlFor="password"
                          className="mb-1.5 block text-xs font-semibold text-neutral-800"
                        >
                          Password
                        </label>
                        <div className="relative">
                          <input
                            id="password"
                            name="password"
                            type={showPassword ? "text" : "password"}
                            required
                            minLength={10}
                            autoComplete="new-password"
                            disabled={loading || googleLoading}
                            placeholder="At least 10 chars, upper/lower & number"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="h-12 w-full rounded-xl border border-black/10 bg-[#fdfdfc] px-4 pr-16 text-sm text-[#111111] outline-none transition placeholder:text-neutral-400 hover:border-black/20 focus:border-[#071943] focus:bg-white focus:ring-4 focus:ring-blue-950/[0.06] disabled:bg-neutral-100"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((value) => !value)}
                            aria-label={
                              showPassword ? "Hide password" : "Show password"
                            }
                            aria-pressed={showPassword}
                            className="absolute inset-y-1.5 right-1.5 rounded-lg px-2.5 text-xs font-semibold text-neutral-500 transition hover:bg-neutral-100 hover:text-[#111111]"
                          >
                            {showPassword ? "Hide" : "Show"}
                          </button>
                        </div>
                        {password && (
                          <div className="mt-2 space-y-1">
                            <div className="grid grid-cols-4 gap-1">
                              {[1, 2, 3, 4].map((step) => (
                                <div
                                  key={step}
                                  className={`h-1.5 rounded-full ${
                                    strength.score >= step
                                      ? strength.barClass
                                      : "bg-neutral-200"
                                  }`}
                                />
                              ))}
                            </div>
                            <p className="text-[11px] font-medium text-neutral-500">
                              Strength: {strength.label}
                            </p>
                          </div>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="confirmPassword"
                          className="mb-1.5 block text-xs font-semibold text-neutral-800"
                        >
                          Confirm password
                        </label>
                        <input
                          id="confirmPassword"
                          name="confirmPassword"
                          type={showPassword ? "text" : "password"}
                          required
                          minLength={10}
                          autoComplete="new-password"
                          disabled={loading || googleLoading}
                          placeholder="Re-enter your password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="h-12 w-full rounded-xl border border-black/10 bg-[#fdfdfc] px-4 text-sm text-[#111111] outline-none transition placeholder:text-neutral-400 hover:border-black/20 focus:border-[#071943] focus:bg-white focus:ring-4 focus:ring-blue-950/[0.06] disabled:bg-neutral-100"
                        />
                      </div>

                      {TURNSTILE_SITE_KEY && (
                        <div className="pt-1">
                          <div
                            ref={turnstileContainerRef}
                            className="flex min-h-[65px] justify-center"
                          />
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={loading || googleLoading}
                        className="group mt-1.5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#071943] px-5 text-sm font-bold text-white shadow-xs transition hover:bg-[#0e2660] disabled:cursor-not-allowed disabled:opacity-50 touch-manipulation"
                      >
                        {loading ? (
                          <>
                            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                            Creating account...
                          </>
                        ) : (
                          <>
                            Create account
                            <span
                              className="transition group-hover:translate-x-0.5"
                              aria-hidden="true"
                            >
                              →
                            </span>
                          </>
                        )}
                      </button>
                    </form>

                    <div className="my-4 flex items-center gap-3">
                      <div className="h-px flex-1 bg-black/[0.08]" />
                      <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-400">
                        Or
                      </span>
                      <div className="h-px flex-1 bg-black/[0.08]" />
                    </div>

                    <button
                      type="button"
                      onClick={handleGoogleSignUp}
                      disabled={googleLoading || loading}
                      className="flex h-12 w-full items-center justify-center gap-2.5 rounded-xl border border-black/12 bg-white text-sm font-semibold text-[#111111] transition hover:border-black/25 hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50 touch-manipulation"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="h-4 w-4 shrink-0"
                        aria-hidden="true"
                      >
                        <path
                          fill="#4285F4"
                          d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.5-1.14 2.77-2.4 3.62v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.48Z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.01c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.21v3.1C3.18 21.3 7.26 24 12 24Z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.28 14.28c-.24-.72-.38-1.49-.38-2.28s.14-1.56.38-2.28V6.62H1.21A11.97 11.97 0 0 0 0 12c0 1.94.46 3.77 1.21 5.38l4.07-3.1Z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.26 0 3.18 2.7 1.21 6.62l4.07 3.1c.95-2.85 3.6-4.97 6.72-4.97Z"
                        />
                      </svg>
                      {googleLoading
                        ? "Redirecting to Google..."
                        : "Continue with Google"}
                    </button>

                    <p className="mt-5 text-center text-xs text-neutral-500">
                      Already have an account?{" "}
                      <Link
                        href="/login"
                        className="font-bold text-[#111111] hover:underline"
                      >
                        Sign in
                      </Link>
                    </p>
                  </>
                )}

                <p className="mt-4 text-center text-[11px] leading-5 text-neutral-500">
                  By creating an account, you agree to our{" "}
                  <Link
                    href="/terms"
                    className="font-semibold text-[#111111] hover:underline"
                  >
                    Terms of Service
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/privacy"
                    className="font-semibold text-[#111111] hover:underline"
                  >
                    Privacy Policy
                  </Link>
                  .
                </p>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}