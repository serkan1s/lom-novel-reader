type RateLimitEnvironment = Pick<
  NodeJS.ProcessEnv,
  "UPSTASH_REDIS_REST_URL" | "UPSTASH_REDIS_REST_TOKEN"
>;

type LoginAttempt = {
  count: number;
  expiresAt: number;
};

const localAttempts = new Map<string, LoginAttempt>();
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

type RateLimitOptions = {
  environment?: RateLimitEnvironment;
  fetcher?: typeof fetch;
  now?: number;
};

function incrementLocalAttempt(key: string, now: number) {
  const current = localAttempts.get(key);
  const next =
    !current || current.expiresAt <= now
      ? { count: 1, expiresAt: now + ATTEMPT_WINDOW_MS }
      : { ...current, count: current.count + 1 };
  localAttempts.set(key, next);
  return next.count;
}

export async function incrementLoginAttempt(
  key: string,
  options: RateLimitOptions = {}
) {
  const environment = options.environment ?? process.env;
  const redisUrl = environment.UPSTASH_REDIS_REST_URL;
  const redisToken = environment.UPSTASH_REDIS_REST_TOKEN;

  if (redisUrl && redisToken) {
    try {
      const response = await (options.fetcher ?? fetch)(`${redisUrl}/pipeline`, {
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
      if (response.ok) {
        const result = (await response.json()) as Array<{ result?: number }>;
        return Number(result[0]?.result ?? 1);
      }
      console.warn(
        `[auth] Upstash rate limiter ${response.status} döndürdü; local sınıra geçildi.`
      );
    } catch (error) {
      console.warn(
        "[auth] Upstash rate limiter kullanılamadı; local sınıra geçildi.",
        error
      );
    }
  }

  // Bu uygulama tek kullanıcılıdır. Upstash bağlı değilse Vercel instance'ı
  // başına koruma, login'i tamamen çökertmekten daha doğru bir fallback'tir.
  return incrementLocalAttempt(key, options.now ?? Date.now());
}

export async function clearLoginAttempts(
  key: string,
  options: RateLimitOptions = {}
) {
  localAttempts.delete(key);
  const environment = options.environment ?? process.env;
  const redisUrl = environment.UPSTASH_REDIS_REST_URL;
  const redisToken = environment.UPSTASH_REDIS_REST_TOKEN;
  if (!redisUrl || !redisToken) return;

  await (options.fetcher ?? fetch)(`${redisUrl}/del/${encodeURIComponent(key)}`, {
    method: "POST",
    cache: "no-store",
    headers: { Authorization: `Bearer ${redisToken}` },
  }).catch(() => undefined);
}

export function resetLocalLoginAttemptsForTests() {
  localAttempts.clear();
}
