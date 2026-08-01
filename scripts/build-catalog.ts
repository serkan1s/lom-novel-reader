import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import * as cheerio from "cheerio";
import { validateBilingualChapter } from "../src/lib/library/validation";
import type {
  NovelCandidate,
  SourceChapterRef,
} from "../src/lib/library/types";
import {
  fetchSourceText,
  SourceFetchError,
} from "../src/lib/sources/http";
import { novelBinAdapter } from "../src/lib/sources/novel-bin";
import { novelFullAdapter } from "../src/lib/sources/novel-full";
import { novelGecesiAdapter } from "../src/lib/sources/novel-gecesi";
import { novelOkuTrAdapter } from "../src/lib/sources/novel-oku-tr";
import { GENERATED_NOVEL_CATALOG } from "../src/generated/catalog.generated";
import {
  isTransientCatalogError,
  mergeVerifiedCatalog,
  type CatalogRefreshFailure,
} from "./catalog/build-policy";
import { CATALOG_SOURCE_POOL } from "./catalog/source-pool";
import { NOVEL_SEEDS } from "./catalog/seeds";

type Seed = {
  id: string;
  title: string;
  titleTr: string;
  author: string;
  totalChapters: number;
  status: "completed" | "ongoing" | "unknown";
  englishSource: "novel-bin" | "novel-full";
  turkishSource: "novel-oku-tr" | "novel-gecesi";
  englishSlug: string;
  turkishSlug: string;
  turkishChapterPad?: number;
};
type VerifiedSeed = Seed & {
  verificationStatus: "ready" | "warning";
};
type LiveTurkishMetadata = {
  titleTr: string;
  totalChapters: number;
  status: Seed["status"];
};
const seeds = NOVEL_SEEDS as unknown as Seed[];

const OUTPUT_FILE = path.join(
  process.cwd(),
  "src/generated/catalog.generated.ts"
);
const MIN_VERIFIED_NOVELS = 90;
const CONCURRENCY = 3;
const previousCatalog =
  GENERATED_NOVEL_CATALOG as unknown as readonly VerifiedSeed[];
let refreshCircuitError: SourceFetchError | null = null;

const sleep = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

async function retry<T>(task: () => Promise<T>) {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      return await task();
    } catch (error) {
      lastError = error;
      if (error instanceof SourceFetchError && error.code === "rate-limited") {
        refreshCircuitError ??= error;
        break;
      }
      if (attempt < 2) await sleep(250 * attempt);
    }
  }
  throw lastError;
}

async function mapConcurrent<T, U>(
  values: T[],
  concurrency: number,
  mapper: (value: T, index: number) => Promise<U>
) {
  const results = new Array<U>(values.length);
  let nextIndex = 0;
  async function worker() {
    while (nextIndex < values.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await mapper(values[index], index);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, values.length) }, () => worker())
  );
  return results;
}

async function liveNovelOkuMetadata() {
  const metadata = new Map<string, LiveTurkishMetadata>();
  await mapConcurrent(
    Array.from({ length: 7 }, (_, index) => index + 1),
    2,
    async (page) => {
      if (refreshCircuitError) return;
      try {
        const html = await retry(() =>
          fetchSourceText(
            `https://novelokutr.net/manga/?m_orderby=alphabet&paged=${page}`
          )
        );
        const $ = cheerio.load(html);
        $(".page-item-detail").each((_, element) => {
          const node = $(element);
          const rootUrl = node.find(".post-title a").first().attr("href") ?? "";
          const slug = rootUrl.match(/\/novel\/([^/]+)\/?$/)?.[1];
          const titleTr = node
            .find(".post-title a")
            .first()
            .text()
            .replace(/\s+/g, " ")
            .trim();
          const rawStatus = node
            .find(".manga-title-badges .text")
            .first()
            .text()
            .replace(/\s+/g, " ")
            .trim();
          const chapterUrl =
            node.find('.chapter-item a[href*="/bolum-"]').first().attr("href") ??
            "";
          const latestChapter = Number(
            chapterUrl.match(/\/bolum-(\d+)/)?.[1] ?? 0
          );
          if (slug && titleTr && latestChapter > 0) {
            metadata.set(slug, {
              titleTr,
              totalChapters: latestChapter,
              status: /tamamlandı|completed/i.test(rawStatus)
                ? "completed"
                : /devam|ongoing/i.test(rawStatus)
                  ? "ongoing"
                  : "unknown",
            });
          }
        });
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        process.stderr.write(
          `[catalog] Türkçe katalog sayfası ${page} yenilenemedi: ${reason}\n`
        );
      }
    }
  );
  return metadata;
}

function novelCandidate(seed: Seed, language: "en" | "tr"): NovelCandidate {
  if (language === "en") {
    const isNovelFull = seed.englishSource === "novel-full";
    return {
      source: seed.englishSource,
      sourceId: seed.englishSlug,
      title: seed.title,
      url: isNovelFull
        ? `https://novelfull.com/${seed.englishSlug}.html`
        : `https://www.novelbin.cc/book/${seed.englishSlug}/`,
      score: 1,
    };
  }
  return {
    source: seed.turkishSource,
    sourceId: seed.turkishSlug,
    title: seed.titleTr,
    url:
      seed.turkishSource === "novel-oku-tr"
        ? `https://novelokutr.net/novel/${seed.turkishSlug}/`
        : `https://www.novelgecesi.com/${seed.turkishSlug}`,
    score: 1,
  };
}

function directChapterReference(
  seed: Seed,
  language: "en" | "tr"
): SourceChapterRef {
  if (language === "en") {
    return {
      source: seed.englishSource,
      sourceId: `${seed.englishSlug}:1`,
      number: 1,
      title: "Chapter 1",
      url:
        seed.englishSource === "novel-full"
          ? `https://novelfull.com/${seed.englishSlug}.html?page=1`
          : `https://www.novelbin.cc/book/${seed.englishSlug}/chapter-1`,
    };
  }
  const pad =
    "turkishChapterPad" in seed && seed.turkishChapterPad
      ? seed.turkishChapterPad
      : 0;
  const order = String(1).padStart(pad, "0");
  return {
    source: seed.turkishSource,
    sourceId: `${seed.turkishSlug}:1`,
    number: 1,
    title: "Bölüm 1",
    url:
      seed.turkishSource === "novel-oku-tr"
        ? `https://novelokutr.net/novel/${seed.turkishSlug}/bolum-${order}/`
        : `https://www.novelgecesi.com/${seed.turkishSlug}/1`,
  };
}

async function resolvedFirstTurkishChapter(seed: Seed) {
  const direct = directChapterReference(seed, "tr");
  try {
    await novelOkuTrAdapter.getChapter(direct);
    return direct;
  } catch {
    const candidate = novelCandidate(seed, "tr");
    const novel =
      seed.turkishSource === "novel-oku-tr"
        ? await novelOkuTrAdapter.getNovel(candidate)
        : await novelGecesiAdapter.getNovel(candidate);
    const first = novel.chapters.find((chapter) => chapter.number === 1);
    if (!first) throw new Error("Türkçe ilk bölüm bulunamadı.");
    return first;
  }
}

async function verifySeed(
  seed: Seed,
  liveMetadata: Map<string, LiveTurkishMetadata>
): Promise<VerifiedSeed> {
  const englishReference = directChapterReference(seed, "en");
  const turkishReference =
    seed.turkishSource === "novel-oku-tr"
      ? await resolvedFirstTurkishChapter(seed)
      : directChapterReference(seed, "tr");
  const englishAdapter =
    seed.englishSource === "novel-full"
      ? novelFullAdapter
      : novelBinAdapter;
  const turkishAdapter =
    seed.turkishSource === "novel-oku-tr"
      ? novelOkuTrAdapter
      : novelGecesiAdapter;
  const [english, turkish] = await Promise.all([
    retry(() => englishAdapter.getChapter(englishReference)),
    retry(() => turkishAdapter.getChapter(turkishReference)),
  ]);
  const validation = validateBilingualChapter(
    english.contentHtml,
    turkish.contentHtml
  );
  const lengthRatio =
    validation.stats.trLength / Math.max(validation.stats.enLength, 1);
  const acceptableWarning =
    validation.stats.enParagraphs >= 3 &&
    validation.stats.trParagraphs >= 3 &&
    lengthRatio >= 0.55 &&
    lengthRatio <= 1.8;
  if (validation.status !== "ready" && !acceptableWarning) {
    throw new Error(validation.warningReasons.join(" · "));
  }

  const live =
    seed.turkishSource === "novel-oku-tr"
      ? liveMetadata.get(seed.turkishSlug)
      : undefined;
  let totalChapters = live?.totalChapters ?? seed.totalChapters;
  if (seed.turkishSource === "novel-gecesi") {
    const raw = await retry(() =>
      fetchSourceText(
        `https://www.novelgecesi.com/api/series/${encodeURIComponent(
          seed.turkishSlug
        )}/chapters`
      )
    );
    const chapters = (
      JSON.parse(raw) as { chapters?: Array<{ chapter?: string }> }
    ).chapters ?? [];
    const liveTotal = Math.max(
      0,
      ...chapters.map((chapter) => Number(chapter.chapter) || 0)
    );
    if (liveTotal > 0) totalChapters = liveTotal;
  }
  return {
    ...seed,
    titleTr: live?.titleTr ?? seed.titleTr,
    totalChapters,
    status: live?.status === "unknown" || !live ? seed.status : live.status,
    verificationStatus: validation.status,
  };
}

async function main() {
  if (seeds.length < 100) {
    throw new Error(
      `Katalog için en az 100 aday gerekli; ${seeds.length} aday bulundu.`
    );
  }
  const liveMetadata = await liveNovelOkuMetadata();
  const refreshFailures: CatalogRefreshFailure[] = [];
  const results = await mapConcurrent(
    seeds,
    CONCURRENCY,
    async (seed, index) => {
      try {
        if (refreshCircuitError) throw refreshCircuitError;
        const verified = await verifySeed(seed, liveMetadata);
        process.stderr.write(
          `[catalog] ${index + 1}/${seeds.length} ✓ ${seed.id}\n`
        );
        return verified;
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        if (error instanceof SourceFetchError && error.code === "rate-limited") {
          refreshCircuitError ??= error;
        }
        refreshFailures.push({
          seed,
          reason,
          transient: isTransientCatalogError(error),
        });
        process.stderr.write(
          `[catalog] ${index + 1}/${seeds.length} ✗ ${seed.id}: ${reason}\n`
        );
        return null;
      }
    }
  );
  const freshVerified = results.filter(
    (item): item is VerifiedSeed => Boolean(item)
  );
  const merged = mergeVerifiedCatalog({
    seeds,
    fresh: freshVerified,
    previous: previousCatalog,
    failures: refreshFailures,
  });
  const reusedIds = new Set(merged.reusedIds);
  const reused = refreshFailures
    .filter((failure) => reusedIds.has(failure.seed.id))
    .map((failure) => ({
      id: failure.seed.id,
      reason: failure.reason,
    }));
  const rejected = refreshFailures
    .filter((failure) => !reusedIds.has(failure.seed.id))
    .map((failure) => ({
      id: failure.seed.id,
      reason: failure.reason,
    }));
  const verified = merged.items.sort((left, right) =>
    left.title.localeCompare(right.title, "en")
  );

  for (const item of reused) {
    process.stderr.write(
      `[catalog] ↺ ${item.id}: son doğrulanmış sürüm korundu (${item.reason})\n`
    );
  }

  if (verified.length < MIN_VERIFIED_NOVELS) {
    throw new Error(
      `Katalog kapsaması yetersiz: ${seeds.length} adaydan ${verified.length} doğrulandı; en az ${MIN_VERIFIED_NOVELS} gerekli.`
    );
  }

  const generatedAt = new Date().toISOString();
  const source = `/* This file is generated by scripts/build-catalog.ts. */\n` +
    `export const GENERATED_CATALOG_META = ${JSON.stringify(
      {
        generatedAt,
        candidateCount: seeds.length,
        verifiedCount: verified.length,
        freshVerifiedCount: freshVerified.length,
        reusedVerifiedCount: reused.length,
        rejectedCount: rejected.length,
        refreshFailureCount: refreshFailures.length,
        degraded: reused.length > 0,
        sourcePoolSize: CATALOG_SOURCE_POOL.length,
        reused,
        rejected,
      },
      null,
      2
    )} as const;\n\n` +
    `export const GENERATED_NOVEL_CATALOG = ${JSON.stringify(
      verified,
      null,
      2
    )} as const;\n`;
  await mkdir(path.dirname(OUTPUT_FILE), { recursive: true });
  await writeFile(OUTPUT_FILE, source);
  console.log(
    JSON.stringify({
      generatedAt,
      candidateCount: seeds.length,
      verifiedCount: verified.length,
      freshVerifiedCount: freshVerified.length,
      reusedVerifiedCount: reused.length,
      rejectedCount: rejected.length,
      refreshFailureCount: refreshFailures.length,
      degraded: reused.length > 0,
      sourcePoolSize: CATALOG_SOURCE_POOL.length,
    })
  );
}

void main();
