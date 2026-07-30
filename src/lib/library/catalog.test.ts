import assert from "node:assert/strict";
import test from "node:test";
import {
  createCatalogNovel,
  VERIFIED_NOVEL_CATALOG,
} from "./catalog";

test("publishes the same eight verified novels without runtime search", () => {
  assert.equal(VERIFIED_NOVEL_CATALOG.length, 8);
  assert.equal(
    new Set(VERIFIED_NOVEL_CATALOG.map((novel) => novel.id)).size,
    VERIFIED_NOVEL_CATALOG.length
  );
  assert.ok(
    VERIFIED_NOVEL_CATALOG.some((novel) => novel.id === "the-perfect-run")
  );
});

test("builds deterministic bilingual chapter references for catalog novels", () => {
  const item = VERIFIED_NOVEL_CATALOG.find(
    (novel) => novel.id === "the-perfect-run"
  );
  assert.ok(item);

  const firstBuild = createCatalogNovel(item);
  const secondBuild = createCatalogNovel(item);
  const firstChapter = firstBuild.canonicalChapters[0];
  const lastChapter = firstBuild.canonicalChapters.at(-1);

  assert.deepEqual(firstBuild, secondBuild);
  assert.equal(firstBuild.catalogVersion, 1);
  assert.equal(firstBuild.canonicalChapters.length, 130);
  assert.equal(
    firstChapter.enRefs[0]?.url,
    "https://www.novelbin.cc/book/the-perfect-run-novel/chapter-1"
  );
  assert.equal(
    firstChapter.trRefs[0]?.url,
    "https://www.novelgecesi.com/the-perfect-run/1"
  );
  assert.equal(lastChapter?.order, 130);
});
