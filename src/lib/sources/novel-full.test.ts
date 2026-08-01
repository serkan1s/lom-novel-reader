import assert from "node:assert/strict";
import test from "node:test";
import type { SourceChapterRef } from "../library/types";
import { novelFullAdapter } from "./novel-full";

function responseAt(url: string, body: string, status = 200) {
  const response = new Response(body, { status });
  Object.defineProperty(response, "url", { value: url });
  return response;
}

test("resolves a global chapter order through NovelFull pagination", async () => {
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];
  const listUrl = "https://novelfull.com/test-novel.html?page=2";
  const chapterUrls = Array.from(
    { length: 50 },
    (_, index) => `/test-novel/chapter-${index + 51}-title.html`
  );
  globalThis.fetch = async (input) => {
    const url = input.toString();
    calls.push(url);
    if (url === listUrl) {
      return responseAt(
        url,
        `<ul class="list-chapter">${chapterUrls
          .map((chapterUrl) => `<li><a href="${chapterUrl}">Chapter</a></li>`)
          .join("")}</ul>`
      );
    }
    if (url.endsWith("/test-novel/chapter-60-title.html")) {
      return responseAt(
        url,
        `<h2><span class="chapter-text">Chapter 60</span></h2>
         <div id="chapter-content"><p>One.</p><p>Two.</p><p>Three.</p></div>`
      );
    }
    return responseAt(url, "Not found", 404);
  };

  const reference: SourceChapterRef = {
    source: "novel-full",
    sourceId: "test-novel:60",
    number: 60,
    title: "Chapter 60",
    url: listUrl,
  };

  try {
    const chapter = await novelFullAdapter.getChapter(reference);

    assert.equal(chapter.heading, "Chapter 60");
    assert.match(chapter.contentHtml, /<p>Three.<\/p>/);
    assert.equal(
      chapter.sourceUrl,
      "https://novelfull.com/test-novel/chapter-60-title.html"
    );
    assert.deepEqual(calls, [
      listUrl,
      "https://novelfull.com/test-novel/chapter-60-title.html",
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
