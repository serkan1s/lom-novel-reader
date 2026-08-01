export type CatalogSourceIdentity = {
  id: string;
  englishSource: string;
  turkishSource: string;
  englishSlug: string;
  turkishSlug: string;
  turkishChapterPad?: number;
};

export type CatalogRefreshFailure = {
  seed: CatalogSourceIdentity;
  reason: string;
  transient: boolean;
};

const TRANSIENT_SOURCE_CODES = new Set([
  "blocked",
  "rate-limited",
  "timeout",
  "upstream",
]);

export function isTransientCatalogError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string" &&
    TRANSIENT_SOURCE_CODES.has(error.code)
  );
}

function hasSameSourceIdentity(
  left: CatalogSourceIdentity,
  right: CatalogSourceIdentity
) {
  return (
    left.id === right.id &&
    left.englishSource === right.englishSource &&
    left.turkishSource === right.turkishSource &&
    left.englishSlug === right.englishSlug &&
    left.turkishSlug === right.turkishSlug &&
    (left.turkishChapterPad ?? 0) === (right.turkishChapterPad ?? 0)
  );
}

export function mergeVerifiedCatalog<T extends CatalogSourceIdentity>({
  seeds,
  fresh,
  previous,
  failures,
}: {
  seeds: readonly CatalogSourceIdentity[];
  fresh: readonly T[];
  previous: readonly T[];
  failures: readonly CatalogRefreshFailure[];
}) {
  const freshById = new Map(fresh.map((item) => [item.id, item]));
  const previousById = new Map(previous.map((item) => [item.id, item]));
  const failuresById = new Map(
    failures.map((failure) => [failure.seed.id, failure])
  );
  const reusedIds: string[] = [];

  return {
    items: seeds.flatMap((seed) => {
      const freshItem = freshById.get(seed.id);
      if (freshItem) return [freshItem];

      const failure = failuresById.get(seed.id);
      const previousItem = previousById.get(seed.id);
      if (
        failure?.transient &&
        previousItem &&
        hasSameSourceIdentity(seed, previousItem)
      ) {
        reusedIds.push(seed.id);
        return [previousItem];
      }
      return [];
    }),
    reusedIds,
  };
}
