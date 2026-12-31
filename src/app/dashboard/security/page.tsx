'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';

type TotpFactor = {
  id: string;
  friendly_name?: string;
  status?: string;
};

type EnrollState = {
  factorId: string;
  qrCode: string; // data:image/svg+xml;utf8,... or data URL from Supabase
  secret: string;
} | null;

export default function AdminSecurityPage() {
  const supabase = createClient();

  const [checkingRole, setCheckingRole] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [factors, setFactors] = useState<TotpFactor[]>([]);
  const [enrollData, setEnrollData] = useState<EnrollState>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const loadFactors = useCallback(async () => {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) {
      setErrorMessage(error.message);
      return;
    }
    setFactors((data?.totp ?? []) as TotpFactor[]);
  }, [supabase]);

  useEffect(() => {
    let active = true;

    async function init() {
      setCheckingRole(true);
      setErrorMessage('');

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (!active) return;

      if (userError || !user) {
        setIsAdmin(false);
        setCheckingRole(false);
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();

      if (!active) return;

      if (profileError || profile?.role !== 'admin') {
        setIsAdmin(false);
        setCheckingRole(false);
        return;
      }

      setIsAdmin(true);
      await loadFactors();
      if (active) setCheckingRole(false);
    }

    init();
    return () => {
      active = false;
    };
  }, [supabase, loadFactors]);

  const handleStartEnroll = async () => {
    setLoading(true);
    setErrorMessage('');
    setStatusMessage('');

    try {
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'AccMarket Admin Authenticator',
      });
      if (error) throw error;

      setEnrollData({
        factorId: data.id,
        qrCode: data.totp.qr_code,
        secret: data.totp.secret,
      });
      setVerifyCode('');
      setStatusMessage(
        'Scan the QR code in your authenticator app, then enter a 6-digit code below.'
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not start TOTP enrollment.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollData) return;

    const code = verifyCode.trim();
    if (!/^\d{6}$/.test(code)) {
      setErrorMessage('Enter the 6-digit code from your authenticator app.');
      return;
    }

    setLoading(true);
    setErrorMessage('');
    setStatusMessage('');

    try {
      const { data: challenge, error: challengeError } =
        await supabase.auth.mfa.challenge({ factorId: enrollData.factorId });
      if (challengeError) throw challengeError;

      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId: enrollData.factorId,
        challengeId: challenge.id,
        code,
      });
      if (verifyError) throw verifyError;

      setEnrollData(null);
      setVerifyCode('');
      await loadFactors();
      setStatusMessage(
        'TOTP 2FA is now enrolled and verified on this admin account.'
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Invalid verification code.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleUnenroll = async (factorId: string) => {
    setLoading(true);
    setErrorMessage('');
    setStatusMessage('');

    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId });
      if (error) throw error;
      await loadFactors();
      setStatusMessage('Authenticator factor removed.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not remove factor.'
      );
    } finally {
      setLoading(false);
    }
  };

  if (checkingRole) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fdfdfc] text-sm text-neutral-500">
        Checking admin access...
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#fdfdfc] p-6 text-center">
        <p className="text-base font-bold text-[#111111]">
          Admin access required
        </p>
        <Link
          href="/dashboard"
          className="rounded-xl bg-[#071943] px-4 py-2.5 text-xs font-bold text-white"
        >
          Back to dashboard
        </Link>
      </div>
    );
  }

  const verifiedFactors = factors.filter((f) => f.status === 'verified');

  return (
    <div className="min-h-screen bg-[#fdfdfc] px-4 py-10 text-[#111111]">
      <div className="mx-auto max-w-xl rounded-3xl border border-black/10 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black tracking-tight">
              Admin 2FA Setup
            </h1>
            <p className="mt-1 text-sm text-neutral-500">
              Enroll an authenticator app (Google Authenticator, Authy, 1Password).
            </p>
          </div>
          <Link
            href="/admin"
            className="rounded-xl border border-black/10 px-3.5 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
          >
            Back to /admin
          </Link>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700"
          >
            {errorMessage}
          </div>
        )}

        {statusMessage && (
          <div
            role="status"
            className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
          >
            {statusMessage}
          </div>
        )}

        <div className="mb-6 rounded-2xl border border-black/10 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
            Enrolled TOTP Factors
          </p>
          {verifiedFactors.length === 0 ? (
            <p className="mt-2 text-sm text-neutral-600">
              No verified authenticator app enrolled yet.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {verifiedFactors.map((factor) => (
                <li
                  key={factor.id}
                  className="flex items-center justify-between rounded-xl bg-neutral-50 px-3 py-2 text-xs"
                >
                  <span className="font-semibold text-[#111111]">
                    {factor.friendly_name || 'Authenticator App'}
                  </span>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleUnenroll(factor.id)}
                    className="rounded-lg border border-red-200 bg-white px-2.5 py-1 font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {!enrollData ? (
          <button
            type="button"
            disabled={loading}
            onClick={handleStartEnroll}
            className="h-12 w-full rounded-xl bg-[#071943] text-sm font-bold text-white transition hover:bg-[#0e2660] disabled:opacity-50"
          >
            {loading ? 'Preparing QR code...' : 'Enroll authenticator app'}
          </button>
        ) : (
          <form onSubmit={handleConfirmEnroll} className="space-y-4">
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-black/10 bg-[#fdfdfc] p-5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={enrollData.qrCode}
                alt="Scan this QR code with your authenticator app"
                className="h-48 w-48 rounded-xl bg-white p-2"
              />
              <p className="text-center text-xs text-neutral-500">
                Manual key:{' '}
                <code className="rounded bg-neutral-100 px-2 py-0.5 font-mono text-[#111111]">
                  {enrollData.secret}
                </code>
              </p>
            </div>

            <div>
              <label
                htmlFor="enroll-code"
                className="mb-1.5 block text-xs font-semibold text-neutral-800"
              >
                6-digit verification code
              </label>
              <input
                id="enroll-code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                placeholder="000000"
                value={verifyCode}
                onChange={(e) =>
                  setVerifyCode(e.target.value.replace(/\D/g, ''))
                }
                className="h-12 w-full rounded-xl border border-black/10 px-4 font-mono text-base tracking-[0.25em]"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => setEnrollData(null)}
                className="h-12 flex-1 rounded-xl border border-black/10 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="h-12 flex-1 rounded-xl bg-[#071943] text-xs font-bold text-white hover:bg-[#0e2660] disabled:opacity-50"
              >
                {loading ? 'Verifying...' : 'Verify & activate'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
