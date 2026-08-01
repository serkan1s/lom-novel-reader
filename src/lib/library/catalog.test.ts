import assert from "node:assert/strict";
import test from "node:test";
import {
  createCatalogNovel,
  getNovelChapter,
  searchVerifiedCatalog,
  VERIFIED_NOVEL_CATALOG,
  VERIFIED_NOVEL_CATALOG_META,
} from "./catalog";

test("publishes at least 90 verified novels including Lord of Mysteries", () => {
  assert.ok(VERIFIED_NOVEL_CATALOG.length >= 90);
  assert.equal(
    new Set(VERIFIED_NOVEL_CATALOG.map((novel) => novel.id)).size,
    VERIFIED_NOVEL_CATALOG.length
  );
  assert.ok(
    VERIFIED_NOVEL_CATALOG.some((novel) => novel.id === "the-perfect-run")
  );
  assert.equal(
    VERIFIED_NOVEL_CATALOG.some(
      (novel) => novel.id === "lord-of-the-mysteries"
    ),
    true
  );
  assert.ok(
    VERIFIED_NOVEL_CATALOG.filter(
      (novel) => novel.turkishSource === "novel-oku-tr"
    ).length >= 85
  );
});

test("records build-time coverage and a 10-20 site source pool", () => {
  assert.equal(VERIFIED_NOVEL_CATALOG_META.candidateCount, 100);
  assert.ok(VERIFIED_NOVEL_CATALOG_META.verifiedCount >= 90);
  assert.equal(
    VERIFIED_NOVEL_CATALOG_META.verifiedCount,
    VERIFIED_NOVEL_CATALOG.length
  );
  assert.ok(VERIFIED_NOVEL_CATALOG_META.sourcePoolSize >= 10);
  assert.ok(VERIFIED_NOVEL_CATALOG_META.sourcePoolSize <= 20);
});

test("builds deterministic bilingual chapter references lazily", () => {
  const item = VERIFIED_NOVEL_CATALOG.find(
    (novel) => novel.id === "the-perfect-run"
  );
  assert.ok(item);

  const firstBuild = createCatalogNovel(item);
  const secondBuild = createCatalogNovel(item);
  const firstChapter = getNovelChapter(firstBuild, 1);
  const lastChapter = getNovelChapter(firstBuild, 130);

  assert.deepEqual(firstBuild, secondBuild);
  assert.equal(firstBuild.catalogVersion, 3);
  assert.equal(firstBuild.canonicalChapters.length, 0);
  assert.equal(
    firstChapter?.enRefs[0]?.url,
    "https://www.novelbin.cc/book/the-perfect-run-novel/chapter-1"
  );
  assert.equal(
    firstChapter?.trRefs[0]?.url,
    "https://novelokutr.net/novel/kusursuz-kosu/bolum-001/"
  );
  assert.equal(lastChapter?.order, 130);
  assert.equal(
    lastChapter?.trRefs[0]?.url,
    "https://novelokutr.net/novel/kusursuz-kosu/bolum-130/"
  );
});

test("keeps even very long novels compact enough for browser storage", () => {
  const item = VERIFIED_NOVEL_CATALOG.reduce((longest, novel) =>
    novel.totalChapters > longest.totalChapters ? novel : longest
  );
  const novel = createCatalogNovel(item);

  assert.ok(item.totalChapters > 6_000);
  assert.ok(JSON.stringify(novel).length < 1_500);
  assert.equal(getNovelChapter(novel, item.totalChapters)?.order, item.totalChapters);
  assert.equal(getNovelChapter(novel, item.totalChapters + 1), undefined);
});

test("exposes all 1451 Desolate Era chapters through the paginated source", () => {
  const item = VERIFIED_NOVEL_CATALOG.find(
    (novel) => novel.id === "desolate-era"
  );
  assert.ok(item);

  const novel = createCatalogNovel(item);

  assert.equal(novel.totalChapters, 1451);
  assert.equal(
    novel.sourceRoots.en,
    "https://novelfull.com/the-desolate-era.html"
  );
  assert.equal(
    getNovelChapter(novel, 1)?.enRefs[0]?.url,
    "https://novelfull.com/the-desolate-era.html?page=1"
  );
  assert.equal(
    getNovelChapter(novel, 60)?.enRefs[0]?.url,
    "https://novelfull.com/the-desolate-era.html?page=2"
  );
  assert.equal(
    getNovelChapter(novel, 1451)?.enRefs[0]?.url,
    "https://novelfull.com/the-desolate-era.html?page=30"
  );
});

test("searches the catalog by English title, Turkish title, and author", () => {
  assert.deepEqual(
    searchVerifiedCatalog("perfect run").map((novel) => novel.id),
    ["the-perfect-run"]
  );
  assert.deepEqual(
    searchVerifiedCatalog("olumsuz kukla").map((novel) => novel.id),
    ["advent-of-immortal-truth"]
  );
  assert.ok(
    searchVerifiedCatalog("er gen").some(
      (novel) => novel.id === "beyond-the-timescape"
    )
  );
  assert.equal(searchVerifiedCatalog("bulunmayan novel").length, 0);
  assert.equal(
    searchVerifiedCatalog("  ").length,
    VERIFIED_NOVEL_CATALOG.length
  );
});
