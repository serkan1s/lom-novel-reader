const ALLOWED_HOSTS = new Set([
  "www.royalroad.com",
  "royalroad.com",
  "novelturk.com",
  "www.novelturk.com",
  "novelbin.cc",
  "www.novelbin.cc",
  "novelfull.com",
  "www.novelfull.com",
  "novelroll.com",
  "www.novelroll.com",
  "novelokutr.net",
  "www.novelokutr.net",
  "novelgecesi.com",
  "www.novelgecesi.com",
]);

const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;
const READER_HOST = "r.jina.ai";

export class SourceFetchError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "blocked"
      | "rate-limited"
      | "not-found"
      | "timeout"
      | "invalid-content"
      | "upstream"
  ) {
    super(message);
    this.name = "SourceFetchError";
  }
}

function assertAllowedUrl(rawUrl: string) {
  const url = new URL(rawUrl);
  if (url.protocol !== "https:" || !ALLOWED_HOSTS.has(url.hostname)) {
    throw new SourceFetchError(
      `Desteklenmeyen kaynak adresi: ${url.hostname}`,
      "invalid-content"
    );
  }
  return url;
}

function readerUrlFor(sourceUrl: URL) {
  return new URL(
    `https://${READER_HOST}/http://${sourceUrl.host}${sourceUrl.pathname}${sourceUrl.search}`
  );
}

function assertReaderUrl(rawUrl: string) {
  const url = new URL(rawUrl);
  if (url.protocol !== "https:" || url.hostname !== READER_HOST) {
    throw new SourceFetchError(
      "Okuma geçidi beklenmeyen bir adrese yönlendirdi.",
      "invalid-content"
    );
  }
}

async function fetchWithTimeout(
  url: URL,
  options: RequestInit,
  timeoutMs: number
) {
  try {
    return await fetch(url, {
      ...options,
      cache: "no-store",
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (
      error instanceof DOMException ||
      (error instanceof Error &&
        (error.name === "TimeoutError" || error.name === "AbortError"))
    ) {
      throw new SourceFetchError(
        "Kaynak isteği zaman aşımına uğradı.",
        "timeout"
      );
    }
    throw new SourceFetchError(
      error instanceof Error ? error.message : "Kaynak bağlantı hatası.",
      "upstream"
    );
  }
}

export async function fetchSourceText(
  rawUrl: string,
  options: { method?: "GET" | "POST" } = {}
) {
  const url = assertAllowedUrl(rawUrl);
  const method = options.method ?? "GET";
  let response = await fetchWithTimeout(
    url,
    {
      method,
      headers: {
        Accept: "text/html,application/json;q=0.9",
        "User-Agent": "LOM personal bilingual reader/1.0",
      },
    },
    10_000
  );
  assertAllowedUrl(response.url);

  if (response.status === 403 && method === "GET") {
    response = await fetchWithTimeout(
      readerUrlFor(url),
      {
        method: "GET",
        headers: {
          Accept: "text/html",
          "User-Agent": "LOM personal bilingual reader/1.0",
          "X-Return-Format": "html",
        },
      },
      20_000
    );
    assertReaderUrl(response.url);
  }

  if (response.status === 403) {
    throw new SourceFetchError("Kaynak erişimi engelledi (403).", "blocked");
  }
  if (response.status === 429) {
    throw new SourceFetchError(
      "Kaynak çok fazla istek nedeniyle beklememizi istedi (429).",
      "rate-limited"
    );
  }
  if (response.status === 404) {
    throw new SourceFetchError("Kaynak sayfa bulunamadı (404).", "not-found");
  }
  if (!response.ok) {
    throw new SourceFetchError(
      `Kaynak ${response.status} yanıtı verdi.`,
      "upstream"
    );
  }

  const contentLength = Number(response.headers.get("content-length") ?? 0);
  if (contentLength > MAX_RESPONSE_BYTES) {
    throw new SourceFetchError("Kaynak yanıtı 5 MB sınırını aşıyor.", "invalid-content");
  }
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength > MAX_RESPONSE_BYTES) {
    throw new SourceFetchError("Kaynak yanıtı 5 MB sınırını aşıyor.", "invalid-content");
  }
  return new TextDecoder().decode(bytes);
}
