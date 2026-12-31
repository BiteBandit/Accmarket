// lib/security/registration-guard.ts
import crypto from "crypto";

export const RESERVED_DOMAINS = new Set(["accmarket.name.ng"]);

export const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com",
  "tempmail.com",
  "guerrillamail.com",
  "10minutemail.com",
  "yopmail.com",
  "throwaway.email",
]);

export function normalizeEmail(raw: string): string {
  const [local, domain] = raw.trim().toLowerCase().split("@");
  if (!local || !domain) return raw.trim().toLowerCase();
  // Strip +tags for gmail/googlemail uniqueness checks while keeping original for display if needed
  const cleanLocal =
    domain === "gmail.com" || domain === "googlemail.com"
      ? local.split("+")[0].replace(/\./g, "")
      : local;
  return `${cleanLocal}@${domain}`;
}

export function hashSignal(value: string): string {
  const pepper = process.env.SECURITY_HASH_PEPPER ?? "";
  return crypto.createHash("sha256").update(`${pepper}:${value}`).digest("hex");
}

export function validatePasswordStrength(password: string): { ok: boolean; reason?: string } {
  if (password.length < 10) return { ok: false, reason: "Use at least 10 characters." };
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    return { ok: false, reason: "Include uppercase, lowercase, and a number." };
  }
  return { ok: true };
}
