import type { Context } from "hono";
import { rateLimiter } from "hono-rate-limiter";
import { HttpStatus } from "./http-status";

const clientIpKey = (c: Context): string => {
  if (Bun.env.TRUST_PROXY === "true") {
    const forwarded = c.req.header("x-forwarded-for");
    const firstIp = forwarded?.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }

  const server = c.env as
    | { requestIP?: (request: Request) => { address: string } | undefined }
    | undefined;
  const socketIp = server?.requestIP?.(c.req.raw)?.address;
  return socketIp ?? "unknown";
};

export const loginLimiter = rateLimiter({
  windowMs: 5 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: clientIpKey,
  handler: (c) =>
    c.json(
      {
        errors:
          "Terlalu banyak percobaan login gagal. Silakan coba lagi dalam beberapa menit.",
      },
      HttpStatus.TOO_MANY_REQUESTS,
    ),
});

export const authSessionLimiter = rateLimiter({
  windowMs: 60 * 1000,
  limit: 60,
  keyGenerator: (c: Context) => {
    const userId = (c.get("user") as { sub?: string } | undefined)?.sub;
    return userId ? `user:${userId}` : `ip:${clientIpKey(c)}`;
  },
  handler: (c) =>
    c.json(
      { errors: "Terlalu banyak request. Silakan coba lagi sebentar lagi." },
      HttpStatus.TOO_MANY_REQUESTS,
    ),
});

export const tokenLimiter = rateLimiter({
  windowMs: 60 * 1000,
  limit: 30,
  skipSuccessfulRequests: true,
  keyGenerator: clientIpKey,
  handler: (c) =>
    c.json(
      {
        errors:
          "Terlalu banyak permintaan refresh token. Silakan coba lagi sebentar lagi.",
      },
      HttpStatus.TOO_MANY_REQUESTS,
    ),
});
