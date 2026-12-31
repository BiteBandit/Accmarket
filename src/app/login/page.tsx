'use client';

import { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { OtpBoxes } from '@/components/OtpBoxes';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          callback?: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
          theme?: 'light' | 'dark' | 'auto';
        }
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId?: string) => void;
    };
  }
}

const TURNSTILE_SCRIPT_ID = 'cf-turnstile-script';
const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '';
const REMEMBERED_EMAIL_KEY = 'accmarket_remembered_email';

function getSafeRedirectPath(rawNext: string | null, fallback = '/dashboard'): string {
  if (!rawNext) return fallback;
  if (!rawNext.startsWith('/') || rawNext.startsWith('//')) return fallback;
  return rawNext;
}

function formatCountdown(seconds: number) {
  const safe = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = createClient();

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [retryAfterSec, setRetryAfterSec] = useState(0);

  // Two-layer rate-limit / cooling-tier UI state
  const [coolingLocked, setCoolingLocked] = useState(false);
  const [lockedEmail, setLockedEmail] = useState('');
  const [rateLimitScope, setRateLimitScope] = useState<'email' | 'ip'>('email');

  // Adaptive Cloudflare Turnstile state
  const [requireTurnstile, setRequireTurnstile] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const turnstileContainerRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);

  // MFA (TOTP / aal2) state for admin / step-up flows
  const [mfaRequired, setMfaRequired] = useState(false);
  const [mfaCode, setMfaCode] = useState('');
  const [mfaLoading, setMfaLoading] = useState(false);
  const [mfaError, setMfaError] = useState('');
  const [mfaSuccess, setMfaSuccess] = useState(false);
  const [pendingPasswordUpdate, setPendingPasswordUpdate] = useState<string | null>(null);

  // Forgot / recovery password modal state
  const [forgotModalOpen, setForgotModalOpen] = useState(false);
  const [resetMode, setResetMode] = useState<'request' | 'update'>('request');
  const [resetEmail, setResetEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetSuccess, setResetSuccess] = useState('');

  const [formData, setFormData] = useState({
    email: '',
    password: '',
    rememberMe: true,
  });

  const isBusy = loading || googleLoading;
  const isRateLimited = retryAfterSec > 0;
  const nextPath = getSafeRedirectPath(searchParams.get('next'), '/dashboard');

  // Query param + OAuth/recovery hash banners
  useEffect(() => {
    const errorParam = searchParams.get('error');
    const mfaParam = searchParams.get('mfa');
    const unverifiedParam = searchParams.get('unverified');
    const resetParam = searchParams.get('reset');
    const typeParam = searchParams.get('type');

    let hashError: string | null = null;
    let hashType: string | null = null;
    if (typeof window !== 'undefined' && window.location.hash) {
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      hashError = hashParams.get('error');
      hashType = hashParams.get('type');
      if (hashParams.has('error') || hashParams.has('sb') || hashParams.has('access_token')) {
        const cleanUrl = `${window.location.pathname}${window.location.search}`;
        window.history.replaceState(null, '', cleanUrl);
      }
    }

    if (errorParam === 'account_deactivated') {
      setErrorMessage(
        'Your account has been deactivated by an administrator. Please contact support.'
      );
    } else if (hashError === 'access_denied') {
      setInfoMessage('Google sign-in was cancelled. You can try again anytime.');
    } else if (errorParam === 'oauth_failed' || errorParam === 'oauth_missing_code') {
      setErrorMessage(
        'Google sign-in could not be completed. Please try again or use email and password.'
      );
    } else if (errorParam === 'session_missing' || errorParam === 'verification_failed') {
      setErrorMessage(
        'Your sign-in link or session expired. Please sign in again.'
      );
    } else if (unverifiedParam === '1') {
      setInfoMessage(
        'Please verify your email address before signing in. Check your inbox and spam folder.'
      );
    }

    if (resetParam === '1' || typeParam === 'recovery' || hashType === 'recovery') {
      setResetMode('update');
      setResetError('');
      setResetSuccess('');
      setForgotModalOpen(true);
    }

    if (mfaParam === '1') {
      setMfaRequired(true);
    }
  }, [searchParams]);

  // Load remembered email only (never tokens or passwords)
  useEffect(() => {
    try {
      const savedEmail = localStorage.getItem(REMEMBERED_EMAIL_KEY);
      if (savedEmail) {
        setFormData((prev) => ({
          ...prev,
          email: savedEmail,
          rememberMe: true,
        }));
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Server-driven backoff countdown timer
  useEffect(() => {
    if (retryAfterSec <= 0) return;
    const interval = window.setInterval(() => {
      setRetryAfterSec((prev) => {
        if (prev <= 1) {
          setCoolingLocked(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [retryAfterSec]);

  // Escape key closes forgot-password modal
  useEffect(() => {
    if (!forgotModalOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setForgotModalOpen(false);
        setResetMode('request');
        setNewPassword('');
        setConfirmPassword('');
        setResetError('');
        setResetSuccess('');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [forgotModalOpen]);

  const resetTurnstileWidget = useCallback(() => {
    setTurnstileToken('');
    if (window.turnstile && turnstileWidgetIdRef.current) {
      try {
        window.turnstile.reset(turnstileWidgetIdRef.current);
      } catch {
        // Ignore widget reset errors
      }
    }
  }, []);

  // Adaptive Turnstile script + widget mount
  useEffect(() => {
    if (!requireTurnstile || !TURNSTILE_SITE_KEY) return;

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
          theme: 'light',
          callback: (token: string) => {
            if (!cancelled) {
              setTurnstileToken(token);
              setErrorMessage('');
            }
          },
          'expired-callback': () => {
            if (!cancelled) setTurnstileToken('');
          },
          'error-callback': () => {
            if (!cancelled) {
              setTurnstileToken('');
              setErrorMessage(
                'Security check could not load. Please refresh or try again.'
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
      const script = document.createElement('script');
      script.id = TURNSTILE_SCRIPT_ID;
      script.src =
        'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.onload = renderWidget;
      document.head.appendChild(script);
    } else {
      existingScript.addEventListener('load', renderWidget, { once: true });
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
  }, [requireTurnstile]);

  const openForgotPasswordModal = () => {
    setResetMode('request');
    setResetEmail(formData.email.trim());
    setNewPassword('');
    setConfirmPassword('');
    setResetError('');
    setResetSuccess('');
    setForgotModalOpen(true);
  };

  const closeForgotPasswordModal = () => {
    setForgotModalOpen(false);
    setResetMode('request');
    setNewPassword('');
    setConfirmPassword('');
    setResetError('');
    setResetSuccess('');
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = resetEmail.trim().toLowerCase();

    if (!cleanEmail || cleanEmail.length > 254) {
      setResetError('Please enter a valid account email address.');
      return;
    }

    setResetLoading(true);
    setResetError('');
    setResetSuccess('');

    try {
      const redirectTo =
        typeof window !== 'undefined'
          ? `${window.location.origin}/auth/callback?next=${encodeURIComponent('/login?reset=1')}`
          : undefined;

      await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo });

      setResetSuccess(
        'If an account exists for that email, a password reset link has been sent. Check your inbox and spam folder.'
      );
    } catch {
      setResetSuccess(
        'If an account exists for that email, a password reset link has been sent. Check your inbox and spam folder.'
      );
    } finally {
      setResetLoading(false);
    }
  };

  const handlePasswordUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');
    setResetSuccess('');

    if (newPassword.length < 8) {
      setResetError('Password must be at least 8 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setResetError('Passwords do not match.');
      return;
    }

    setUpdatingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });

      if (error) {
        if (/aal2|mfa|factor/i.test(error.message)) {
          setPendingPasswordUpdate(newPassword);
          setNewPassword('');
          setConfirmPassword('');
          setForgotModalOpen(false);
          setResetMode('request');
          setInfoMessage(
            'Enter your 6-digit authenticator code to finish updating your password.'
          );
          setMfaError('');
          setMfaSuccess(false);
          setMfaCode('');
          setMfaRequired(true);
          return;
        }

        setResetError(
          error.message || 'Could not update your password. Request a new reset link.'
        );
        return;
      }

      setPendingPasswordUpdate(null);
      setNewPassword('');
      setConfirmPassword('');
      setResetSuccess('Password updated. You can now sign in with your new password.');
      setResetMode('request');

      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', '/login');
      }
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (isBusy) return;

    setGoogleLoading(true);
    setErrorMessage('');
    setInfoMessage('');

    try {
      const origin =
        typeof window !== 'undefined' ? window.location.origin : '';
      const redirectTo = `${origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          queryParams: {
            prompt: 'select_account',
          },
        },
      });

      if (error) {
        setErrorMessage(error.message || 'Unable to start Google sign-in.');
        setGoogleLoading(false);
      }
    } catch {
      setErrorMessage('Unable to start Google sign-in. Please try again.');
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy || isRateLimited) return;

    const cleanEmail = formData.email.trim().toLowerCase();
    const password = formData.password;

    if (!cleanEmail || !password) {
      setErrorMessage('Please enter both your email address and password.');
      return;
    }

    if (requireTurnstile && TURNSTILE_SITE_KEY && !turnstileToken) {
      setErrorMessage('Please complete the security verification challenge.');
      return;
    }

    setLoading(true);
    setErrorMessage('');
    setInfoMessage('');

    try {
      try {
        if (formData.rememberMe) {
          localStorage.setItem(REMEMBERED_EMAIL_KEY, cleanEmail);
        } else {
          localStorage.removeItem(REMEMBERED_EMAIL_KEY);
        }
      } catch {
        // Ignore storage errors
      }

      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          email: cleanEmail,
          password,
          turnstileToken: turnstileToken || undefined,
        }),
      });

      const headerRetry = Number(response.headers.get('Retry-After') || '0');
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        reason?: string;
        locked?: boolean;
        scope?: 'email' | 'ip';
        retryAfter?: number;
        requireTurnstile?: boolean;
        requiresMfa?: boolean;
        redirectTo?: string;
      };

      if (data.requireTurnstile) {
        setRequireTurnstile(true);
      }

      const retrySeconds = Number(data.retryAfter || headerRetry || 0);
      if (retrySeconds > 0 && !response.ok) {
        setRetryAfterSec(retrySeconds);
      }

      if (!response.ok || !data.ok) {
        resetTurnstileWidget();
        const nextScope: 'email' | 'ip' = data.scope === 'ip' ? 'ip' : 'email';
        setRateLimitScope(nextScope);
        if (data.locked) {
          setCoolingLocked(true);
          setLockedEmail(cleanEmail);
        } else if (nextScope !== 'ip') {
          setCoolingLocked(false);
        }

        if (data.reason === 'unconfirmed_email') {
          setInfoMessage(
            data.error || 'Please verify your email address before signing in.'
          );
          setErrorMessage('');
        } else {
          setErrorMessage(data.error || 'Incorrect email or password.');
        }
        setLoading(false);
        return;
      }

      setCoolingLocked(false);
      setLockedEmail('');
      setRetryAfterSec(0);

      if (data.requiresMfa) {
        setMfaRequired(true);
        setMfaError('');
        setMfaSuccess(false);
        setLoading(false);
        return;
      }

      const safeApiRedirect =
        data.redirectTo &&
        data.redirectTo.startsWith('/') &&
        !data.redirectTo.startsWith('//')
          ? data.redirectTo
          : null;

      if (safeApiRedirect?.startsWith('/login?mfa=1')) {
        setMfaRequired(true);
        setMfaError('');
        setMfaSuccess(false);
        setLoading(false);
        return;
      }

      const destination = safeApiRedirect ?? nextPath;
      window.location.assign(destination);
    } catch {
      resetTurnstileWidget();
      setErrorMessage('Unable to complete sign-in right now. Please try again.');
      setLoading(false);
    }
  };

  const verifyMfaCode = useCallback(
    async (rawCode: string) => {
      if (mfaLoading || mfaSuccess) return;

      const code = rawCode.replace(/\D/g, '').slice(0, 6);
      if (!/^\d{6}$/.test(code)) {
        setMfaError('incomplete');
        return;
      }

      setMfaLoading(true);
      setMfaError('');
      setMfaSuccess(false);

      try {
        const { data: factorsData, error: factorsError } =
          await supabase.auth.mfa.listFactors();
        if (factorsError) throw factorsError;

        const totpFactor = factorsData?.totp?.[0];
        if (!totpFactor) {
          setMfaError('missing_factor');
          setMfaLoading(false);
          return;
        }

        const { data: challengeData, error: challengeError } =
          await supabase.auth.mfa.challenge({ factorId: totpFactor.id });
        if (challengeError) throw challengeError;

        const { error: verifyError } = await supabase.auth.mfa.verify({
          factorId: totpFactor.id,
          challengeId: challengeData.id,
          code,
        });
        if (verifyError) throw verifyError;

        if (pendingPasswordUpdate) {
          const { error: updateError } = await supabase.auth.updateUser({
            password: pendingPasswordUpdate,
          });
          if (updateError) {
            setPendingPasswordUpdate(null);
            setMfaSuccess(false);
            setMfaLoading(false);
            setMfaRequired(false);
            setResetMode('update');
            setResetError(
              updateError.message ||
                '2FA succeeded, but your password could not be updated. Please try again.'
            );
            setForgotModalOpen(true);
            return;
          }

          setPendingPasswordUpdate(null);
          setInfoMessage(
            'Password updated and verified. You can now sign in with your new password.'
          );
          if (typeof window !== 'undefined') {
            window.history.replaceState(null, '', '/login');
          }
          setMfaSuccess(true);
          await new Promise((resolve) => window.setTimeout(resolve, 600));
          setMfaRequired(false);
          setMfaCode('');
          setMfaSuccess(false);
          setMfaLoading(false);
          return;
        }

        setMfaSuccess(true);
        await new Promise((resolve) => window.setTimeout(resolve, 600));

        const target = nextPath.startsWith('/admin') ? nextPath : '/admin/dashboard';
router.replace(target);
router.refresh();
} catch {
  setMfaError('invalid');
  setMfaSuccess(false);
  setMfaCode('');
  setMfaLoading(false);
}

    },
    [
      mfaLoading,
      mfaSuccess,
      nextPath,
      pendingPasswordUpdate,
      router,
      supabase.auth,
    ]
  );

  const handleMfaVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    await verifyMfaCode(mfaCode);
  };

  return (
    <div className="accmarket-grid min-h-screen bg-[#fdfdfc] text-[#111111]">
      <div className="flex min-h-screen flex-col">
        {/* Clean Sticky Header */}
        <header className="sticky top-0 z-30 border-b border-black/[0.06] bg-white/85 backdrop-blur-md">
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
                className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-neutral-600 transition hover:bg-black/[0.04] hover:text-[#111111]"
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
                href="/register"
                className="hidden rounded-full border border-black/15 bg-white px-4 py-2 text-xs font-semibold text-[#111111] shadow-sm transition hover:border-black/30 hover:bg-neutral-50 sm:inline-flex"
              >
                Create an account
              </Link>
            </nav>
          </div>
        </header>

        {/* Main Content */}
        <main className="mx-auto flex w-full max-w-6xl flex-1 items-center justify-center px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
          <div className="grid w-full items-center gap-10 lg:grid-cols-12 lg:gap-12 xl:gap-16">
            {/* Left Illustration + Headline Column */}
            <div className="hidden lg:col-span-7 lg:flex lg:flex-col lg:items-start">
              <div className="w-full max-w-lg">
                <div className="mb-8 w-full max-w-[440px]">
                  <Image
                    src="/images/login-illustration.webp"
                    alt="Sign in to AccMarket securely"
                    width={520}
                    height={380}
                    className="h-auto w-full object-contain"
                    priority
                  />
                </div>

                <h1 className="text-4xl font-black leading-[1.1] tracking-[-0.035em] text-[#111111] xl:text-[2.75rem]">
                  Your digital marketplace,
                  <br />
                  with confidence.
                </h1>

                <p className="mt-4 max-w-md text-[15px] leading-7 text-neutral-600">
                  Manage your listings, track active transactions, and access
                  your AccMarket account from one secure workspace.
                </p>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <div className="inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-white px-4 py-2 text-xs font-semibold text-[#111111] shadow-sm">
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

                  <div className="inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-white px-4 py-2 text-xs font-semibold text-[#111111] shadow-sm">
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

            {/* Right Sign-In / MFA Card */}
            <div className="mx-auto w-full max-w-[440px] lg:col-span-5 lg:ml-auto lg:mr-0">
              <div className="mx-auto mb-4 w-56 sm:w-64 lg:hidden">
                <Image
                  src="/images/login-illustration.webp"
                  alt="Sign in to AccMarket"
                  width={320}
                  height={230}
                  className="h-auto w-full object-contain"
                  priority
                />
              </div>

              <div className="rounded-3xl border border-black/[0.08] bg-white p-6 shadow-[0_20px_50px_-20px_rgba(17,17,17,0.08)] sm:p-9">
                <div className="mb-7 text-center">
                  <div className="mb-3.5 inline-flex items-center gap-2 rounded-full border border-black/[0.06] bg-neutral-50/90 px-3 py-1 text-[11px] font-medium tracking-wide text-neutral-600">
                    <span
                      className={[
                        'h-1.5 w-1.5 rounded-full transition-colors',
                        mfaRequired && mfaSuccess
                          ? 'bg-emerald-500'
                          : mfaRequired
                            ? 'bg-[#071943]'
                            : 'bg-blue-600',
                      ].join(' ')}
                    />
                    {mfaRequired
                      ? mfaSuccess
                        ? 'Verified'
                        : '2FA Verification'
                      : 'Account Access'}
                  </div>

                  <h2 className="font-serif text-[2rem] font-normal leading-[1.15] tracking-[-0.02em] text-[#111111] sm:text-[2.25rem]">
                    {mfaRequired ? 'Confirm your code' : 'Welcome back'}
                  </h2>
                  <p className="mx-auto mt-2 max-w-[30ch] text-[13.5px] leading-relaxed text-neutral-500">
                    {mfaRequired
                      ? pendingPasswordUpdate
                        ? 'Enter your 6-digit code to finish updating your password.'
                        : 'Enter the 6-digit code from your authenticator app.'
                      : 'Pick up where you left off on AccMarket.'}
                  </p>
                </div>

                {infoMessage && !errorMessage && !mfaRequired && (
                  <div
                    role="status"
                    className="mb-5 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3.5 text-xs font-medium leading-5 text-blue-800"
                  >
                    {infoMessage}
                  </div>
                )}

                {mfaRequired ? (
                  <form onSubmit={handleMfaVerify} className="space-y-5">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-neutral-800">
                          Authenticator code
                        </span>
                        {mfaCode.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setMfaCode('');
                              setMfaError('');
                              setMfaSuccess(false);
                            }}
                            className="text-xs font-semibold text-neutral-500 transition hover:text-[#111111]"
                          >
                            Clear
                          </button>
                        )}
                      </div>

                      <OtpBoxes
                        value={mfaCode}
                        onChange={(next) => {
                          setMfaCode(next);
                          if (mfaError) setMfaError('');
                          if (mfaSuccess) setMfaSuccess(false);
                        }}
                        onComplete={(completedCode) => {
                          void verifyMfaCode(completedCode);
                        }}
                        disabled={mfaLoading || mfaSuccess}
                        error={Boolean(mfaError)}
                        success={mfaSuccess}
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={mfaLoading || mfaSuccess || mfaCode.length !== 6}
                      className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#071943] px-5 text-sm font-bold text-white shadow-sm transition hover:bg-[#0e2660] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {mfaSuccess
                        ? 'Verified'
                        : mfaLoading
                          ? 'Verifying...'
                          : pendingPasswordUpdate
                            ? 'Verify & update password'
                            : 'Verify & continue'}
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        await supabase.auth.signOut();
                        setPendingPasswordUpdate(null);
                        setMfaRequired(false);
                        setMfaCode('');
                        setMfaError('');
                        setMfaSuccess(false);
                      }}
                      className="w-full rounded-xl border border-black/10 py-2.5 text-xs font-semibold text-neutral-600 transition hover:bg-neutral-50"
                    >
                      Sign in with a different account
                    </button>
                  </form>
                ) : (
                  <>
                    {isRateLimited ? (
                      <div
                        role="alert"
                        className="mb-5 flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4"
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-xs font-bold text-amber-800">
                          !
                        </span>
                        <div>
                          <p className="text-xs font-bold text-amber-950">
                            {coolingLocked
                              ? 'Account sign-in temporarily locked'
                              : rateLimitScope === 'ip'
                                ? 'Network rate limit active'
                                : 'Temporary sign-in delay'}
                          </p>
                          <p className="mt-1 text-xs leading-5 text-amber-800">
                            {coolingLocked ? (
                              <>
                                Too many failed attempts for this email. Try again in{' '}
                                <strong className="font-mono">
                                  {formatCountdown(retryAfterSec)}
                                </strong>{' '}
                                or{' '}
                                <button
                                  type="button"
                                  onClick={openForgotPasswordModal}
                                  className="font-bold underline"
                                >
                                  reset your password
                                </button>
                                .
                              </>
                            ) : rateLimitScope === 'ip' ? (
                              <>
                                Too many sign-in attempts from this network. Please wait{' '}
                                <strong className="font-mono">
                                  {formatCountdown(retryAfterSec)}
                                </strong>{' '}
                                before trying again.
                              </>
                            ) : (
                              <>
                                Please wait{' '}
                                <strong className="font-mono">
                                  {formatCountdown(retryAfterSec)}
                                </strong>{' '}
                                before trying again, or{' '}
                                <button
                                  type="button"
                                  onClick={openForgotPasswordModal}
                                  className="font-bold underline"
                                >
                                  reset your password
                                </button>
                                .
                              </>
                            )}
                          </p>
                        </div>
                      </div>
                    ) : errorMessage ? (
                      <div
                        role="alert"
                        className="mb-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-xs font-medium leading-5 text-red-700"
                      >
                        {errorMessage}
                      </div>
                    ) : null}

                    <form onSubmit={handleSubmit} className="space-y-4">
                      <div>
                        <label
                          htmlFor="login-email"
                          className="mb-1.5 block text-xs font-semibold text-neutral-800"
                        >
                          Email address
                        </label>
                        <input
                          id="login-email"
                          type="email"
                          autoComplete="email"
                          inputMode="email"
                          required
                          disabled={isBusy}
                          placeholder="you@example.com"
                          value={formData.email}
                          onChange={(e) => {
                            const nextEmail = e.target.value;
                            const normalizedNext = nextEmail.trim().toLowerCase();
                            setFormData((prev) => ({ ...prev, email: nextEmail }));
                            if (rateLimitScope === 'email' && lockedEmail) {
                              if (normalizedNext === lockedEmail) {
                                setCoolingLocked(true);
                                setErrorMessage('');
                              } else {
                                setCoolingLocked(false);
                                setRetryAfterSec(0);
                              }
                            }
                          }}
                          className="h-12 w-full rounded-xl border border-black/10 bg-[#fdfdfc] px-4 text-sm text-[#111111] outline-none transition placeholder:text-neutral-400 hover:border-black/20 focus:border-[#071943] focus:bg-white focus:ring-4 focus:ring-blue-950/[0.06] disabled:bg-neutral-100"
                        />
                      </div>

                      <div>
                        <div className="mb-1.5 flex items-center justify-between">
                          <label
                            htmlFor="login-password"
                            className="text-xs font-semibold text-neutral-800"
                          >
                            Password
                          </label>
                          <button
                            type="button"
                            onClick={openForgotPasswordModal}
                            className="text-xs font-semibold text-blue-600 transition hover:text-blue-800 hover:underline"
                          >
                            Forgot password?
                          </button>
                        </div>
                        <div className="relative">
                          <input
                            id="login-password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="current-password"
                            required
                            disabled={isBusy || isRateLimited}
                            placeholder="Enter your password"
                            value={formData.password}
                            onChange={(e) =>
                              setFormData({
                                ...formData,
                                password: e.target.value,
                              })
                            }
                            className="h-12 w-full rounded-xl border border-black/10 bg-[#fdfdfc] px-4 pr-16 text-sm text-[#111111] outline-none transition placeholder:text-neutral-400 hover:border-black/20 focus:border-[#071943] focus:bg-white focus:ring-4 focus:ring-blue-950/[0.06] disabled:cursor-not-allowed disabled:bg-neutral-100"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((value) => !value)}
                            aria-label={
                              showPassword ? 'Hide password' : 'Show password'
                            }
                            aria-pressed={showPassword}
                            className="absolute inset-y-1.5 right-1.5 rounded-lg px-2.5 text-xs font-semibold text-neutral-500 transition hover:bg-neutral-100 hover:text-[#111111]"
                          >
                            {showPassword ? 'Hide' : 'Show'}
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <label className="flex cursor-pointer items-center gap-2 text-xs text-neutral-600">
                          <input
                            type="checkbox"
                            checked={formData.rememberMe}
                            onChange={(e) =>
                              setFormData({
                                ...formData,
                                rememberMe: e.target.checked,
                              })
                            }
                            className="h-4 w-4 rounded border-neutral-300 accent-[#071943] focus:ring-[#071943]"
                          />
                          Remember my email
                        </label>
                        <span className="text-[11px] font-medium text-neutral-400">
                          Private &amp; Secure
                        </span>
                      </div>

                      {requireTurnstile && TURNSTILE_SITE_KEY && (
                        <div className="pt-1">
                          <div
                            ref={turnstileContainerRef}
                            className="flex min-h-[65px] justify-center"
                          />
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={isBusy || isRateLimited}
                        className="group mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#071943] px-5 text-sm font-bold text-white shadow-sm transition hover:bg-[#0e2660] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isRateLimited ? (
                          `Try again in ${formatCountdown(retryAfterSec)}`
                        ) : loading ? (
                          <>
                            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                            Signing in...
                          </>
                        ) : (
                          <>
                            Continue to account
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

                    <div className="my-5 flex items-center gap-3">
                      <div className="h-px flex-1 bg-black/[0.08]" />
                      <span className="text-[11px] font-medium text-neutral-400">
                        or
                      </span>
                      <div className="h-px flex-1 bg-black/[0.08]" />
                    </div>

                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      disabled={isBusy}
                      className="flex h-12 w-full items-center justify-center gap-2.5 rounded-xl border border-black/12 bg-white px-4 text-sm font-semibold text-[#111111] shadow-sm transition hover:border-black/25 hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {googleLoading ? (
                        <>
                          <span className="h-4 w-4 animate-spin rounded-full border-2 border-neutral-300 border-t-[#111111]" />
                          Redirecting to Google...
                        </>
                      ) : (
                        <>
                          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
                            <path
                              fill="#4285F4"
                              d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.5-1.14 2.77-2.4 3.62v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.89Z"
                            />
                            <path
                              fill="#34A853"
                              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.01c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.26v3.1C3.23 21.31 7.31 24 12 24Z"
                            />
                            <path
                              fill="#FBBC05"
                              d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28v-3.1H1.26A11.98 11.98 0 0 0 0 12c0 1.93.46 3.76 1.26 5.38l4.02-3.1Z"
                            />
                            <path
                              fill="#EA4335"
                              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.23 2.69 1.26 6.62l4.02 3.1c.95-2.85 3.6-4.96 6.72-4.96Z"
                            />
                          </svg>
                          Continue with Google
                        </>
                      )}
                    </button>

                    <p className="mt-5 text-center text-xs text-neutral-500">
                      New to AccMarket?{' '}
                      <Link
                        href="/register"
                        className="font-semibold text-[#111111] underline decoration-black/25 underline-offset-4 transition hover:decoration-[#111111]"
                      >
                        Create an account
                      </Link>
                    </p>
                  </>
                )}

                <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-[11px] text-neutral-500">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    className="h-3.5 w-3.5 text-emerald-600"
                    aria-hidden="true"
                  >
                    <path
                      d="M12 3 19 6v5c0 4.6-2.8 8.1-7 10-4.2-1.9-7-5.4-7-10V6l7-3Z"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinejoin="round"
                    />
                    <path
                      d="m9 12 2 2 4-4"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  Never share your password or verification codes.
                </p>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Password recovery / update dialog */}
      {forgotModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="forgot-password-modal-title"
          onClick={closeForgotPasswordModal}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-5 rounded-3xl border border-black/10 bg-white p-6 shadow-2xl sm:p-8"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-blue-600">
                  Account recovery
                </p>
                <h2
                  id="forgot-password-modal-title"
                  className="mt-1 text-xl font-black tracking-tight text-[#111111]"
                >
                  {resetMode === 'update' ? 'Set a new password' : 'Reset your password'}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeForgotPasswordModal}
                aria-label="Close reset password dialog"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-black/10 text-neutral-500 transition hover:bg-neutral-50 hover:text-[#111111]"
              >
                ✕
              </button>
            </div>
            <p className="text-sm leading-6 text-neutral-500">
              {resetMode === 'update'
                ? 'Choose a strong password of at least 8 characters for your AccMarket account.'
                : 'Enter the email address associated with your account. If an account exists, we’ll send a password reset link.'}
            </p>

            {resetError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700"
              >
                {resetError}
              </div>
            )}
            {resetSuccess && (
              <div
                role="status"
                className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium leading-5 text-emerald-800"
              >
                {resetSuccess}
              </div>
            )}

            {resetMode === 'update' ? (
              <form onSubmit={handlePasswordUpdateSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="new-password"
                    className="mb-1.5 block text-xs font-semibold text-neutral-800"
                  >
                    New password
                  </label>
                  <input
                    id="new-password"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    placeholder="At least 8 characters"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="h-12 w-full rounded-xl border border-black/10 bg-[#fdfdfc] px-4 text-sm text-[#111111] outline-none transition placeholder:text-neutral-400 focus:border-[#071943] focus:bg-white focus:ring-4 focus:ring-blue-950/[0.06]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="confirm-new-password"
                    className="mb-1.5 block text-xs font-semibold text-neutral-800"
                  >
                    Confirm new password
                  </label>
                  <input
                    id="confirm-new-password"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    placeholder="Re-enter your password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="h-12 w-full rounded-xl border border-black/10 bg-[#fdfdfc] px-4 text-sm text-[#111111] outline-none transition placeholder:text-neutral-400 focus:border-[#071943] focus:bg-white focus:ring-4 focus:ring-blue-950/[0.06]"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={closeForgotPasswordModal}
                    className="rounded-xl border border-black/10 px-4 py-2.5 text-xs font-semibold text-neutral-700 transition hover:bg-neutral-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={updatingPassword}
                    className="rounded-xl bg-[#071943] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#0e2660] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {updatingPassword ? 'Updating...' : 'Update password'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleForgotPasswordSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="reset-email"
                    className="mb-1.5 block text-xs font-semibold text-neutral-800"
                  >
                    Email address
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    autoComplete="email"
                    required
                    placeholder="you@example.com"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    className="h-12 w-full rounded-xl border border-black/10 bg-[#fdfdfc] px-4 text-sm text-[#111111] outline-none transition placeholder:text-neutral-400 focus:border-[#071943] focus:bg-white focus:ring-4 focus:ring-blue-950/[0.06]"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={closeForgotPasswordModal}
                    className="rounded-xl border border-black/10 px-4 py-2.5 text-xs font-semibold text-neutral-700 transition hover:bg-neutral-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={resetLoading}
                    className="rounded-xl bg-[#071943] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#0e2660] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {resetLoading ? 'Sending link...' : 'Send reset link'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#fdfdfc] text-sm font-medium text-neutral-500">
          Loading...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}