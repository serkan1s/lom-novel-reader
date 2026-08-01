import assert from "node:assert/strict";
import test from "node:test";
import {
  isTransientCatalogError,
  mergeVerifiedCatalog,
  type CatalogRefreshFailure,
  type CatalogSourceIdentity,
} from "../../../scripts/catalog/build-policy";

type VerifiedItem = CatalogSourceIdentity & {
  title: string;
  verificationStatus: "ready";
};

function identity(index: number): CatalogSourceIdentity {
  return {
    id: `novel-${index}`,
    englishSource: "novel-bin",
    turkishSource: "novel-oku-tr",
    englishSlug: `novel-${index}-en`,
    turkishSlug: `novel-${index}-tr`,
  };
}

function verified(index: number): VerifiedItem {
  return {
    ...identity(index),
    title: `Novel ${index}`,
    verificationStatus: "ready",
  };
}

test("reuses matching last-known-good entries when a refresh is rate limited", () => {
  const seeds = Array.from({ length: 100 }, (_, index) => identity(index));
  const previous = Array.from({ length: 94 }, (_, index) => verified(index));
  const fresh = Array.from({ length: 10 }, (_, index) => verified(index));
  const failures: CatalogRefreshFailure[] = seeds.slice(10).map((seed) => ({
    seed,
    reason: "Kaynak çok fazla istek nedeniyle beklememizi istedi (429).",
    transient: true,
  }));

  const result = mergeVerifiedCatalog({
    seeds,
    fresh,
    previous,
    failures,
  });

  assert.equal(result.items.length, 94);
  assert.equal(result.reusedIds.length, 84);
  assert.equal(new Set(result.items.map((item) => item.id)).size, 94);
});

test("does not reuse stale entries after a source mapping changes", () => {
  const previous = [verified(1)];
  const changedSeed = {
    ...identity(1),
    englishSlug: "novel-1-new-source",
  };

  const result = mergeVerifiedCatalog({
    seeds: [changedSeed],
    fresh: [],
    previous,
    failures: [
      {
        seed: changedSeed,
        reason: "temporary upstream failure",
        transient: true,
      },
    ],
  });

  assert.deepEqual(result.items, []);
  assert.deepEqual(result.reusedIds, []);
});

test("does not reuse a chapter mapping after its padding changes", () => {
  const previous = [{ ...verified(1), turkishChapterPad: 3 }];
  const changedSeed = { ...identity(1), turkishChapterPad: 4 };

  const result = mergeVerifiedCatalog({
    seeds: [changedSeed],
    fresh: [],
    previous,
    failures: [
      {
        seed: changedSeed,
        reason: "temporary upstream failure",
        transient: true,
      },
    ],
  });

  assert.deepEqual(result.items, []);
  assert.deepEqual(result.reusedIds, []);
});

test("does not hide deterministic content validation failures", () => {
  const seed = identity(1);
  const result = mergeVerifiedCatalog({
    seeds: [seed],
    fresh: [],
    previous: [verified(1)],
    failures: [
      {
        seed,
        reason: "Paragraf eşleşmesi geçersiz.",
        transient: false,
      },
    ],
  });

  assert.deepEqual(result.items, []);
  assert.deepEqual(result.reusedIds, []);
});

test("classifies only temporary source failures as reusable", () => {
  assert.equal(isTransientCatalogError({ code: "rate-limited" }), true);
  assert.equal(isTransientCatalogError({ code: "timeout" }), true);
  assert.equal(isTransientCatalogError({ code: "upstream" }), true);
  assert.equal(isTransientCatalogError({ code: "blocked" }), true);
  assert.equal(isTransientCatalogError({ code: "not-found" }), false);
  assert.equal(isTransientCatalogError({ code: "invalid-content" }), false);
  assert.equal(isTransientCatalogError(new Error("429 in a string")), false);
});
