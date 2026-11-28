// lib/auth.ts — create and check admin session tokens (JWTs).

import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "admin_session";
const SESSION_HOURS = 2;
export const SESSION_MAX_AGE = SESSION_HOURS * 60 * 60; // in seconds

function getSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET is missing or too short. Set it in .env.local");
  }
  return new TextEncoder().encode(secret);
}

// Makes a signed token that says "this is an admin" and expires in 2 hours.
export async function createSessionToken() {
  return new SignJWT({ role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_HOURS}h`)
    .sign(getSecret());
}

// True only if the token was signed with OUR secret, isn't expired, and says "admin".
export async function isValidSession(token: string | undefined) {
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, getSecret(), { algorithms: ["HS256"] });
    return payload.role === "admin";
  } catch {
    return false; // tampered, expired, or garbage
  }
}