import assert from "node:assert/strict";
import test from "node:test";
import {
  incrementLoginAttempt,
  resetLocalLoginAttemptsForTests,
} from "./login-rate-limit";

test("production login remains available when Upstash is not configured", async () => {
  resetLocalLoginAttemptsForTests();
  const environment = {
    UPSTASH_REDIS_REST_URL: undefined,
    UPSTASH_REDIS_REST_TOKEN: undefined,
  };

  assert.equal(
    await incrementLoginAttempt("production:user", {
      environment,
      now: 1_000,
    }),
    1
  );
  assert.equal(
    await incrementLoginAttempt("production:user", {
      environment,
      now: 2_000,
    }),
    2
  );
});

test("falls back locally when the configured rate limiter is unavailable", async () => {
  resetLocalLoginAttemptsForTests();
  const environment = {
    UPSTASH_REDIS_REST_URL: "https://rate-limit.invalid",
    UPSTASH_REDIS_REST_TOKEN: "test-token",
  };
  const fetcher: typeof fetch = async () =>
    new Response("unavailable", { status: 503 });

  assert.equal(
    await incrementLoginAttempt("production:fallback", {
      environment,
      fetcher,
      now: 1_000,
    }),
    1
  );
});
