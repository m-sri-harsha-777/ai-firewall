// proxy.ts — runs before every request.
// (Next.js 16+ name; older versions called this file middleware.ts)

import { NextResponse, type NextRequest } from "next/server";
import { isValidSession, SESSION_COOKIE } from "@/lib/auth";

const isDev = process.env.NODE_ENV === "development";

// ---------- 1. Content Security Policy ----------
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self'${isDev ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

function withSecurityHeaders(res: NextResponse) {
  res.headers.set("Content-Security-Policy", CSP);
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  return res;
}

// ---------- 2. Rate limiting (token bucket) ----------
const CAPACITY = 5;               // burst of 5
const REFILL_PER_SECOND = 1 / 6;  // then 10 per minute

type Bucket = { tokens: number; updatedAt: number };
const g = globalThis as typeof globalThis & { __rateBuckets?: Map<string, Bucket> };
const buckets = (g.__rateBuckets ??= new Map<string, Bucket>());

function takeToken(key: string) {
  const now = Date.now();
  const bucket = buckets.get(key) ?? { tokens: CAPACITY, updatedAt: now };
  const secondsPassed = (now - bucket.updatedAt) / 1000;
  bucket.tokens = Math.min(CAPACITY, bucket.tokens + secondsPassed * REFILL_PER_SECOND);
  bucket.updatedAt = now;

  if (bucket.tokens < 1) {
    buckets.set(key, bucket);
    return { allowed: false, retryAfter: Math.ceil((1 - bucket.tokens) / REFILL_PER_SECOND) };
  }
  bucket.tokens -= 1;
  buckets.set(key, bucket);
  return { allowed: true, retryAfter: 0 };
}

// Endpoints that get rate-limited (each has its own bucket per visitor).
const RATE_LIMITED = ["/api/chat", "/api/login"];
const MAX_BODY_BYTES = 20_000;

// Pages/APIs that require an admin login.
const isProtected = (path: string) =>
  path.startsWith("/dashboard") || path.startsWith("/api/telemetry");

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // A. Rate limit + size cap on expensive or sensitive endpoints
  if (RATE_LIMITED.includes(pathname) && request.method === "POST") {
    const size = Number(request.headers.get("content-length") ?? 0);
    if (size > MAX_BODY_BYTES) {
      return withSecurityHeaders(NextResponse.json({ error: "Request too large." }, { status: 413 }));
    }
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
    const { allowed, retryAfter } = takeToken(`${pathname}:${ip}`);
    if (!allowed) {
      const res = NextResponse.json({ error: `Too many requests. Try again in ${retryAfter}s.` }, { status: 429 });
      res.headers.set("Retry-After", String(retryAfter));
      return withSecurityHeaders(res);
    }
  }

  // B. Admin-only areas
  if (isProtected(pathname)) {
    const loggedIn = await isValidSession(request.cookies.get(SESSION_COOKIE)?.value);
    if (!loggedIn) {
      // APIs get a plain "401 Unauthorized"; pages get sent to the login screen.
      if (pathname.startsWith("/api/")) {
        return withSecurityHeaders(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
      }
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("from", pathname);
      return withSecurityHeaders(NextResponse.redirect(loginUrl));
    }
  }

  return withSecurityHeaders(NextResponse.next());
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};