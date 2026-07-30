import assert from "node:assert/strict";
import test from "node:test";
import { fetchSourceText } from "./http";

function responseAt(
  url: string,
  body: BodyInit,
  init: ResponseInit
) {
  const response = new Response(body, init);
  Object.defineProperty(response, "url", { value: url });
  return response;
}

test("returns a direct source response without using the reader fallback", async () => {
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = async (input) => {
    const url = input.toString();
    calls.push(url);
    return responseAt(url, "<p>Direct chapter</p>", { status: 200 });
  };

  try {
    const result = await fetchSourceText(
      "https://www.novelbin.cc/book/test/chapter-1"
    );

    assert.equal(result, "<p>Direct chapter</p>");
    assert.deepEqual(calls, [
      "https://www.novelbin.cc/book/test/chapter-1",
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("uses the free HTML reader fallback when a source blocks the server", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; headers: Headers }> = [];
  globalThis.fetch = async (input, init) => {
    const url = input.toString();
    calls.push({ url, headers: new Headers(init?.headers) });
    if (calls.length === 1) {
      return responseAt(url, "Forbidden", { status: 403 });
    }
    return responseAt(
      url,
      '<article id="novel-content"><p>Fallback chapter</p></article>',
      { status: 200 }
    );
  };

  try {
    const result = await fetchSourceText(
      "https://www.novelgecesi.com/test-novel/1"
    );

    assert.match(result, /Fallback chapter/);
    assert.equal(
      calls[1]?.url,
      "https://r.jina.ai/http://www.novelgecesi.com/test-novel/1"
    );
    assert.equal(calls[1]?.headers.get("X-Return-Format"), "html");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
