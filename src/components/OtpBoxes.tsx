"use client";

import React, { useEffect, useRef, useState } from "react";

interface OtpBoxesProps {
  value: string;
  onChange: (next: string) => void;
  onComplete?: (code: string) => void;
  disabled?: boolean;
  error?: boolean;
  success?: boolean;
  autoFocus?: boolean;
}

const LENGTH = 6;

export function OtpBoxes({
  value,
  onChange,
  onComplete,
  disabled = false,
  error = false,
  success = false,
  autoFocus = true,
}: OtpBoxesProps) {
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [popIndex, setPopIndex] = useState<number | null>(null);
  const [shaking, setShaking] = useState(false);
  const prevErrorRef = useRef(false);

  const digits = Array.from({ length: LENGTH }, (_, i) => value[i] ?? "");

  // Shake once when error transitions from false -> true (not on value clear)
  useEffect(() => {
    const justErrored = error && !prevErrorRef.current;
    prevErrorRef.current = error;

    if (!justErrored || success) return;
    setShaking(true);
    const t = window.setTimeout(() => setShaking(false), 420);
    return () => window.clearTimeout(t);
  }, [error, success]);

  useEffect(() => {
    if (autoFocus && !disabled) {
      inputsRef.current[0]?.focus();
    }
  }, [autoFocus, disabled]);

  const focusSlot = (idx: number) => {
    const clamped = Math.max(0, Math.min(LENGTH - 1, idx));
    setActiveIndex(clamped);
    inputsRef.current[clamped]?.focus();
    inputsRef.current[clamped]?.select();
  };

  const commitValue = (next: string, lastEditedIdx?: number) => {
    const clean = next.replace(/\D/g, "").slice(0, LENGTH);
    onChange(clean);

    if (typeof lastEditedIdx === "number" && clean[lastEditedIdx]) {
      setPopIndex(lastEditedIdx);
      window.setTimeout(
        () => setPopIndex((curr) => (curr === lastEditedIdx ? null : curr)),
        180
      );
    }

    if (clean.length === LENGTH) {
      onComplete?.(clean);
    }
  };

  const handleChange = (idx: number, raw: string) => {
    const numeric = raw.replace(/\D/g, "");
    if (!numeric) return;

    // Handles iOS/Android SMS or Authenticator autofill into one slot
    if (numeric.length > 1) {
      commitValue(numeric, Math.min(LENGTH - 1, numeric.length - 1));
      focusSlot(Math.min(LENGTH - 1, numeric.length));
      return;
    }

    const arr = [...digits];
    arr[idx] = numeric;
    commitValue(arr.join(""), idx);
    if (idx < LENGTH - 1) {
      focusSlot(idx + 1);
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      const arr = [...digits];
      if (arr[idx]) {
        arr[idx] = "";
        onChange(arr.join(""));
        setActiveIndex(idx);
      } else if (idx > 0) {
        arr[idx - 1] = "";
        onChange(arr.join(""));
        focusSlot(idx - 1);
      }
      return;
    }

    if (e.key === "ArrowLeft") {
      e.preventDefault();
      focusSlot(idx - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      focusSlot(idx + 1);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, LENGTH);
    if (!pasted) return;
    commitValue(pasted, pasted.length - 1);
    focusSlot(Math.min(LENGTH - 1, pasted.length));
  };

  return (
    <div
      role="group"
      aria-label="Authenticator code"
      aria-invalid={error || undefined}
      className={`flex items-center justify-center gap-2 sm:gap-2.5 ${
        shaking ? "otp-shake" : ""
      }`}
    >
      {digits.map((digit, idx) => {
        const isFilled = Boolean(digit);
        const isFocused = activeIndex === idx && !disabled && !success;
        const isPopping = popIndex === idx;

        return (
          <React.Fragment key={idx}>
            {idx === 3 && (
              <span
                aria-hidden="true"
                className={`mx-0.5 h-0.5 w-2.5 rounded-full transition-colors ${
                  error
                    ? "bg-rose-400"
                    : success
                      ? "bg-emerald-400"
                      : "bg-slate-300"
                }`}
              />
            )}
            <div className="relative">
              <input
                ref={(el) => {
                  inputsRef.current[idx] = el;
                }}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete={idx === 0 ? "one-time-code" : "off"}
                aria-label={`Digit ${idx + 1} of ${LENGTH}`}
                disabled={disabled}
                value={digit}
                onFocus={() => setActiveIndex(idx)}
                onChange={(e) => handleChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                onPaste={handlePaste}
                className={[
                  "h-13 w-11 sm:h-14 sm:w-12 rounded-xl border text-center text-xl font-semibold tabular-nums outline-none transition-all duration-200",
                  "caret-transparent select-none",
                  error
                    ? "border-rose-500 bg-rose-50/75 text-rose-700 ring-2 ring-rose-500/20"
                    : success
                      ? "border-emerald-500 bg-emerald-50/75 text-emerald-700 ring-2 ring-emerald-500/20"
                      : isFocused
                        ? "border-[#0b234a] bg-white text-slate-900 ring-4 ring-[#0b234a]/12 -translate-y-0.5 shadow-sm"
                        : isFilled
                          ? "border-slate-300 bg-white text-slate-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]"
                          : "border-slate-200 bg-slate-50/80 text-slate-900 hover:border-slate-300",
                  isPopping ? "otp-pop" : "",
                  disabled ? "opacity-75 cursor-not-allowed" : "cursor-text",
                ].join(" ")}
              />

              {/* Animated cursor bar when focused & empty */}
              {isFocused && !isFilled && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-3 mx-auto h-0.5 w-4 rounded-full bg-[#0b234a] animate-pulse"
                />
              )}
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
}
