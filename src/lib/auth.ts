import {
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

const SESSION_COOKIE = "lom_session";
const SESSION_SECONDS = 60 * 60 * 24 * 7;
const DEV_USERNAME = "serkan";
const DEV_PASSWORD = "lom";
const DEV_SECRET = "lom-development-secret-change-me";

type SessionPayload = {
  username: string;
  expiresAt: number;
};

const localAttempts = new Map<string, { count: number; expiresAt: number }>();

function safeEqualText(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) return false;
  return timingSafeEqual(leftBuffer, rightBuffer);
}

function verifyPassword(password: string) {
  const encoded = process.env.LOM_PASSWORD_SCRYPT;
  if (!encoded) {
    return process.env.NODE_ENV !== "production" && safeEqualText(password, DEV_PASSWORD);
  }
  const [saltHex, expectedHex] = encoded.split(":");
  if (!saltHex || !expectedHex) return false;
  try {
    const actual = scryptSync(password, Buffer.from(saltHex, "hex"), 32);
    const expected = Buffer.from(expectedHex, "hex");
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

function sessionSecret() {
  const configured = process.env.LOM_SESSION_SECRET;
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") {
    throw new Error("LOM_SESSION_SECRET production ortamında zorunludur.");
  }
  return DEV_SECRET;
}

function sign(value: string) {
  return createHmac("sha256", sessionSecret()).update(value).digest("base64url");
}

function createSessionToken(username: string) {
  const payload: SessionPayload = {
    username,
    expiresAt: Date.now() + SESSION_SECONDS * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${sign(encoded)}`;
}

function readSessionToken(token: string | undefined) {
  if (!token) return null;
  const [encoded, signature] = token.split(".");
  if (!encoded || !signature || !safeEqualText(sign(encoded), signature)) {
    return null;
  }
  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (!payload.username || payload.expiresAt <= Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

async function rateLimitKey(username: string) {
  const requestHeaders = await headers();
  const ip =
    requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    requestHeaders.get("x-real-ip") ??
    "local";
  return `lom:login:${ip}:${username.toLocaleLowerCase("en")}`;
}

async function incrementLoginAttempt(key: string) {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (redisUrl && redisToken) {
    const response = await fetch(`${redisUrl}/pipeline`, {
      method: "POST",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${redisToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", key],
        ["EXPIRE", key, 900, "NX"],
      ]),
    });
    if (!response.ok) throw new Error("Login rate limiter yanıt vermedi.");
    const result = (await response.json()) as Array<{ result?: number }>;
    return Number(result[0]?.result ?? 1);
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("Production login rate limiter yapılandırılmamış.");
  }
  const now = Date.now();
  const current = localAttempts.get(key);
  const next =
    !current || current.expiresAt <= now
      ? { count: 1, expiresAt: now + 15 * 60 * 1000 }
      : { ...current, count: current.count + 1 };
  localAttempts.set(key, next);
  return next.count;
}

async function clearLoginAttempts(key: string) {
  localAttempts.delete(key);
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!redisUrl || !redisToken) return;
  await fetch(`${redisUrl}/del/${encodeURIComponent(key)}`, {
    method: "POST",
    cache: "no-store",
    headers: { Authorization: `Bearer ${redisToken}` },
  }).catch(() => undefined);
}

export async function login(username: string, password: string) {
  const normalizedUsername = username.normalize("NFKC").trim();
  const expectedUsername = process.env.LOM_USERNAME ?? DEV_USERNAME;
  const key = await rateLimitKey(normalizedUsername);
  const attempts = await incrementLoginAttempt(key);
  if (attempts > 5) {
    return { ok: false as const, message: "Çok fazla deneme. 15 dakika bekle." };
  }
  if (
    !safeEqualText(normalizedUsername, expectedUsername) ||
    !verifyPassword(password)
  ) {
    return { ok: false as const, message: "Kullanıcı adı veya parola hatalı." };
  }
  await clearLoginAttempts(key);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, createSessionToken(expectedUsername), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
  return { ok: true as const };
}

export async function getSession() {
  const cookieStore = await cookies();
  return readSessionToken(cookieStore.get(SESSION_COOKIE)?.value);
}

export async function requireSession() {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

export async function logout() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}

export function createPasswordHash(password: string) {
  const salt = randomBytes(16);
  const derived = scryptSync(password, salt, 32);
  return `${salt.toString("hex")}:${derived.toString("hex")}`;
}

export const developmentCredentials =
  process.env.NODE_ENV === "production"
    ? null
    : { username: DEV_USERNAME, password: DEV_PASSWORD };
