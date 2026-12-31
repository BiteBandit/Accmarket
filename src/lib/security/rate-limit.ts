// lib/security/rate-limit.ts
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

const redis =
  redisUrl && redisToken
    ? new Redis({ url: redisUrl, token: redisToken })
    : null;

/**
 * Limits registration bursts per hashed IP address across serverless instances.
 * Matches `5 - ipRes.remaining` burst calculation in POST /api/auth/register.
 */
export const registerIpLimit = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(5, "15 m"),
      prefix: "accmarket:register:ip",
      analytics: false,
    })
  : null;

/**
 * Limits repeated registration attempts against the same normalized email hash.
 */
export const registerEmailLimit = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(3, "1 h"),
      prefix: "accmarket:register:email",
      analytics: false,
    })
  : null;

/**
 * Limits outbound OTP SMS requests per normalized E.164 phone hash.
 */
export const phoneOtpSendLimit = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(3, "15 m"),
      prefix: "accmarket:otp:send",
      analytics: false,
    })
  : null;

/**
 * Limits OTP code verification guesses to slow brute-force attempts.
 */
export const phoneOtpVerifyLimit = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(5, "15 m"),
      prefix: "accmarket:otp:verify",
      analytics: false,
    })
  : null;
