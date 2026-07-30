import {
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  clearLoginAttempts,
  incrementLoginAttempt,
} from "./login-rate-limit";

const SESSION_COOKIE = "lom_session";
const SESSION_SECONDS = 60 * 60 * 24 * 7;
const DEV_USERNAME = "serkan";
const DEV_PASSWORD = "lom";
const DEV_SECRET = "lom-development-secret-change-me";

type SessionPayload = {
  username: string;
  expiresAt: number;
};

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
  if (
    process.env.NODE_ENV === "production" &&
    !process.env.LOM_SESSION_SECRET
  ) {
    return null;
  }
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

function productionConfigurationError() {
  if (process.env.NODE_ENV !== "production") return null;
  const missing = [
    !process.env.LOM_USERNAME && "LOM_USERNAME",
    !process.env.LOM_PASSWORD_SCRYPT && "LOM_PASSWORD_SCRYPT",
    !process.env.LOM_SESSION_SECRET && "LOM_SESSION_SECRET",
    process.env.VERCEL &&
      !process.env.BLOB_READ_WRITE_TOKEN &&
      "BLOB_READ_WRITE_TOKEN",
  ].filter((name): name is string => Boolean(name));
  if (!missing.length) return null;
  return `Sunucu girişi henüz yapılandırılmamış. Vercel Environment Variables içine şunları ekle: ${missing.join(
    ", "
  )}.`;
}

export async function login(username: string, password: string) {
  const configurationError = productionConfigurationError();
  if (configurationError) {
    return { ok: false as const, message: configurationError };
  }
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
