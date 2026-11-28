// app/api/login/route.ts
import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createSessionToken, SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/auth";

// Compare in constant time, so the response speed doesn't reveal how close a guess was.
function safeEqual(a: string, b: string) {
  const hashA = createHash("sha256").update(a).digest();
  const hashB = createHash("sha256").update(b).digest();
  return timingSafeEqual(hashA, hashB);
}

export async function POST(req: Request) {
  let password: unknown;
  try {
    ({ password } = await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) {
    return NextResponse.json({ error: "Server is not configured." }, { status: 500 });
  }
  if (typeof password !== "string" || !safeEqual(password, expected)) {
    return NextResponse.json({ error: "Wrong password." }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await createSessionToken(), {
    httpOnly: true,                                  // page JavaScript can't read it
    secure: process.env.NODE_ENV === "production",   // HTTPS-only once deployed
    sameSite: "strict",                              // not sent on requests from other sites
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return res;
}