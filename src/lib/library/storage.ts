import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

type StoredJson<T> = {
  value: T;
  etag: string;
};

const localLocks = new Map<string, Promise<unknown>>();

function useBlobStorage() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

function safeKey(key: string) {
  const normalized = key.replaceAll("\\", "/").replace(/^\/+/, "");
  if (!normalized || normalized.split("/").some((part) => part === "..")) {
    throw new Error(`Geçersiz storage anahtarı: ${key}`);
  }
  return normalized;
}

function localPath(key: string) {
  const root = process.env.LOM_DATA_DIR
    ? path.resolve(process.env.LOM_DATA_DIR)
    : path.join(process.cwd(), ".lom-data");
  return path.join(root, safeKey(key));
}

function jsonEtag(raw: string) {
  return createHash("sha256").update(raw).digest("hex");
}

async function readLocalJson<T>(key: string): Promise<StoredJson<T> | null> {
  try {
    const raw = await readFile(localPath(key), "utf8");
    return { value: JSON.parse(raw) as T, etag: jsonEtag(raw) };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

async function writeLocalJson<T>(key: string, value: T) {
  const target = localPath(key);
  await mkdir(path.dirname(target), { recursive: true });
  const raw = `${JSON.stringify(value, null, 2)}\n`;
  const temporary = `${target}.${randomUUID()}.tmp`;
  await writeFile(temporary, raw, { encoding: "utf8", mode: 0o600 });
  await rename(temporary, target);
  return { value, etag: jsonEtag(raw) };
}

async function readBlobJson<T>(key: string): Promise<StoredJson<T> | null> {
  const { get } = await import("@vercel/blob");
  const result = await get(safeKey(key), {
    access: "private",
    token: process.env.BLOB_READ_WRITE_TOKEN,
  });
  if (!result || result.statusCode === 304 || !result.stream) return null;
  const raw = await new Response(result.stream).text();
  return { value: JSON.parse(raw) as T, etag: result.blob.etag };
}

async function writeBlobJson<T>(
  key: string,
  value: T,
  expectedEtag?: string
): Promise<StoredJson<T>> {
  const { put } = await import("@vercel/blob");
  const raw = `${JSON.stringify(value, null, 2)}\n`;
  const result = await put(safeKey(key), raw, {
    access: "private",
    contentType: "application/json; charset=utf-8",
    addRandomSuffix: false,
    allowOverwrite: Boolean(expectedEtag),
    ifMatch: expectedEtag,
    token: process.env.BLOB_READ_WRITE_TOKEN,
  });
  return { value, etag: result.etag };
}

export async function readJson<T>(key: string): Promise<T | null> {
  const stored = useBlobStorage()
    ? await readBlobJson<T>(key)
    : await readLocalJson<T>(key);
  return stored?.value ?? null;
}

export async function writeJson<T>(key: string, value: T): Promise<T> {
  if (!useBlobStorage()) {
    return (await writeLocalJson(key, value)).value;
  }

  const existing = await readBlobJson<T>(key);
  return (await writeBlobJson(key, value, existing?.etag)).value;
}

async function withLocalLock<T>(key: string, operation: () => Promise<T>) {
  const previous = localLocks.get(key) ?? Promise.resolve();
  const current = previous.catch(() => undefined).then(operation);
  localLocks.set(key, current);
  try {
    return await current;
  } finally {
    if (localLocks.get(key) === current) localLocks.delete(key);
  }
}

export async function updateJson<T>(
  key: string,
  fallback: () => T,
  updater: (current: T) => T
): Promise<T> {
  if (!useBlobStorage()) {
    return withLocalLock(key, async () => {
      const current = (await readLocalJson<T>(key))?.value ?? fallback();
      return (await writeLocalJson(key, updater(current))).value;
    });
  }

  const { BlobPreconditionFailedError } = await import("@vercel/blob");
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const current = await readBlobJson<T>(key);
    const next = updater(current?.value ?? fallback());
    try {
      return (await writeBlobJson(key, next, current?.etag)).value;
    } catch (error) {
      if (error instanceof BlobPreconditionFailedError) continue;
      throw error;
    }
  }
  throw new Error(`Storage çakışması çözülemedi: ${key}`);
}

export function storageMode() {
  return useBlobStorage() ? "vercel-blob" : "local-json";
}
