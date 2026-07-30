import { randomUUID } from "node:crypto";
import { createAlignedParagraphs } from "../align-paragraphs";
import { getSeedChapter } from "../seed-data";
import {
  contentHash,
  normalizeTitle,
  sanitizeStoryHtml,
} from "../sources/clean";
import { SourceFetchError } from "../sources/http";
import {
  discoverNovel,
  fetchChapterReference,
} from "../sources";
import {
  getChapter,
  getNovel,
  getPreparation,
  getProgress,
  listNovels,
  publishNovel,
  saveNovel,
  saveChapter,
  savePreparation,
  saveProgress,
} from "./repository";
import type {
  CanonicalChapter,
  ChapterLanguage,
  ChapterRecord,
  NovelCard,
  NovelRecord,
  PreparationRecord,
  SourceChapterRef,
} from "./types";
import { validateBilingualChapter } from "./validation";

const LEGACY_NOVEL_ID = "lord-of-mysteries";
const LEGACY_TOTAL = 1432;
const VALIDATOR_VERSION = "alignment-v3" as const;

function legacyCanonicalChapter(order: number): CanonicalChapter {
  return {
    id: `legacy-lom-${String(order).padStart(4, "0")}`,
    order,
    title: `Chapter ${order}`,
    enRefs: [],
    trRefs: [],
  };
}

export async function ensureLegacyNovel() {
  const existing = await getNovel(LEGACY_NOVEL_ID);
  if (existing) return existing;
  const now = new Date().toISOString();
  const novel: NovelRecord = {
    id: LEGACY_NOVEL_ID,
    slug: LEGACY_NOVEL_ID,
    title: "Lord of Mysteries",
    titleEn: "Lord of Mysteries",
    titleTr: "Gizemlerin Efendisi",
    author: "Cuttlefish That Loves Diving",
    totalChapters: LEGACY_TOTAL,
    status: "completed",
    sourceRoots: {
      en: "https://novelight.net/book/lord-of-the-mysteries/",
      tr: "https://novelokutr.net/novel/lord-of-the-mysteries/",
    },
    sourceNovelIds: { en: "legacy-lom-en", tr: "legacy-lom-tr" },
    canonicalChapters: Array.from(
      { length: LEGACY_TOTAL },
      (_, index) => legacyCanonicalChapter(index + 1)
    ),
    legacySeed: true,
    createdAt: now,
    updatedAt: now,
  };
  await publishNovel(novel);
  return novel;
}

export async function getLibraryCards(): Promise<NovelCard[]> {
  await ensureLegacyNovel();
  const novels = await listNovels();
  return Promise.all(
    novels.map(async (novel) => {
      const firstId = novel.canonicalChapters[0]?.id ?? "";
      const progress = await getProgress(novel.id, firstId);
      const currentOrder =
        novel.canonicalChapters.find(
          (chapter) => chapter.id === progress.lastReadCanonicalChapterId
        )?.order ?? 1;
      return { novel, progress, currentOrder };
    })
  );
}

function emptyLanguage(
  heading: string,
  sourceUrls: string[],
  errorMessage?: string
): ChapterLanguage {
  return {
    heading,
    contentHtml: "",
    sourceUrls,
    sourceHash: "",
    errorMessage,
  };
}

async function fetchLanguage(
  references: SourceChapterRef[],
  fallbackHeading: string,
  sourceRoot?: string
) {
  if (!references.length) {
    return emptyLanguage(
      fallbackHeading,
      sourceRoot ? [sourceRoot] : [],
      "Bu dilde karşılık gelen bölüm bulunamadı."
    );
  }
  try {
    const chapters = await Promise.all(
      references.map((reference) => fetchChapterReference(reference))
    );
    const contentHtml = chapters
      .map((chapter) => chapter.contentHtml)
      .join("\n");
    return {
      heading:
        chapters.map((chapter) => chapter.heading).join(" / ") ||
        fallbackHeading,
      contentHtml,
      sourceUrls: chapters.map((chapter) => chapter.sourceUrl),
      sourceHash: contentHash(contentHtml),
    } satisfies ChapterLanguage;
  } catch (error) {
    return emptyLanguage(
      fallbackHeading,
      references.map((reference) => reference.url),
      error instanceof Error ? error.message : "Kaynak bölüm alınamadı."
    );
  }
}

function preparationFromError(
  novelId: string,
  canonicalChapterId: string,
  error: unknown
): PreparationRecord {
  const blocked =
    error instanceof SourceFetchError &&
    (error.code === "blocked" || error.code === "rate-limited");
  return {
    novelId,
    canonicalChapterId,
    status: blocked ? "blocked" : "failed",
    attemptCount: 1,
    lastError: error instanceof Error ? error.message : "Bölüm hazırlanamadı.",
    updatedAt: new Date().toISOString(),
  };
}

async function prepareLegacyChapter(
  novel: NovelRecord,
  canonical: CanonicalChapter
) {
  const seed = await getSeedChapter(canonical.order);
  if (!seed) {
    const error = new Error("Legacy seed içinde bu bölüm bulunamadı.");
    await savePreparation(
      preparationFromError(novel.id, canonical.id, error)
    );
    throw error;
  }
  const enHtml = sanitizeStoryHtml(seed.en.contentHtml);
  const trHtml = sanitizeStoryHtml(seed.tr.contentHtml);
  const validation = validateBilingualChapter(enHtml, trHtml);
  const bothPresent = Boolean(enHtml && trHtml);
  const chapter: ChapterRecord = {
    novelId: novel.id,
    canonicalChapterId: canonical.id,
    order: canonical.order,
    status: bothPresent ? "ready" : "warning",
    warningReasons: bothPresent
      ? []
      : validation.warningReasons,
    en: {
      heading: seed.en.heading,
      contentHtml: enHtml,
      sourceUrls: seed.en.sourceUrl ? [seed.en.sourceUrl] : [],
      sourceHash: contentHash(enHtml),
      errorMessage: seed.en.errorMessage,
    },
    tr: {
      heading: seed.tr.heading,
      contentHtml: trHtml,
      sourceUrls: seed.tr.sourceUrl ? [seed.tr.sourceUrl] : [],
      sourceHash: contentHash(trHtml),
      errorMessage: seed.tr.errorMessage,
    },
    alignedParagraphs: createAlignedParagraphs(enHtml, trHtml),
    validatorVersion: VALIDATOR_VERSION,
    preparedAt: new Date().toISOString(),
  };
  await saveChapter(chapter);
  await savePreparation({
    novelId: novel.id,
    canonicalChapterId: canonical.id,
    status: chapter.status,
    attemptCount: 0,
    updatedAt: chapter.preparedAt,
  });
  return chapter;
}

export async function prepareChapter(novelId: string, order: number) {
  const novel = await getNovel(novelId);
  if (!novel) throw new Error("Novel bulunamadı.");
  const canonical = novel.canonicalChapters.find(
    (chapter) => chapter.order === order
  );
  if (!canonical) throw new Error("Bölüm bulunamadı.");
  const existing = await getChapter(novel.id, canonical.id);
  if (existing?.validatorVersion === VALIDATOR_VERSION) return existing;

  if (novel.legacySeed) {
    return prepareLegacyChapter(novel, canonical);
  }

  const leaseId = randomUUID();
  const currentPreparation = await getPreparation(novel.id, canonical.id);
  await savePreparation({
    novelId: novel.id,
    canonicalChapterId: canonical.id,
    status: "preparing",
    attemptCount: (currentPreparation?.attemptCount ?? 0) + 1,
    leaseId,
    leaseUntil: new Date(Date.now() + 90_000).toISOString(),
    updatedAt: new Date().toISOString(),
  });

  try {
    const [en, tr] = await Promise.all([
      fetchLanguage(
        canonical.enRefs,
        canonical.title,
        novel.sourceRoots.en
      ),
      fetchLanguage(
        canonical.trRefs,
        `Bölüm ${canonical.order}`,
        novel.sourceRoots.tr
      ),
    ]);
    if (!en.contentHtml && !tr.contentHtml) {
      throw new Error(
        [en.errorMessage, tr.errorMessage].filter(Boolean).join(" · ") ||
          "İki dilde de bölüm içeriği alınamadı."
      );
    }
    const validation = validateBilingualChapter(
      en.contentHtml,
      tr.contentHtml
    );
    const sourceErrors = [en.errorMessage, tr.errorMessage].filter(
      (message): message is string => Boolean(message)
    );
    const warningReasons = [
      ...sourceErrors,
      ...validation.warningReasons,
    ];
    const chapter: ChapterRecord = {
      novelId: novel.id,
      canonicalChapterId: canonical.id,
      order: canonical.order,
      status: warningReasons.length ? "warning" : "ready",
      warningReasons,
      en,
      tr,
      alignedParagraphs: validation.alignedParagraphs,
      validatorVersion: VALIDATOR_VERSION,
      preparedAt: new Date().toISOString(),
    };
    await saveChapter(chapter);
    await savePreparation({
      novelId: novel.id,
      canonicalChapterId: canonical.id,
      status: chapter.status,
      attemptCount: (currentPreparation?.attemptCount ?? 0) + 1,
      updatedAt: chapter.preparedAt,
    });
    return chapter;
  } catch (error) {
    await savePreparation(
      preparationFromError(novel.id, canonical.id, error)
    );
    throw error;
  }
}

export async function createNovel(query: string) {
  const normalizedQuery = normalizeTitle(query);
  const published = await listNovels();
  const publishedMatch = published.find(
    (novel) =>
      normalizeTitle(novel.title) === normalizedQuery ||
      normalizeTitle(novel.titleEn) === normalizedQuery ||
      normalizeTitle(novel.titleTr) === normalizedQuery
  );
  if (publishedMatch) return publishedMatch;

  const discovered = await discoverNovel(query);
  const existing = await getNovel(discovered.id);
  if (existing && published.some((novel) => novel.id === existing.id)) {
    return existing;
  }
  const novel = existing ?? discovered;

  const sampleOrders = novel.canonicalChapters
    .slice(0, 3)
    .map((chapter) => chapter.order);
  await saveNovel(novel);
  try {
    const samples = [];
    for (const order of sampleOrders) {
      samples.push(await prepareChapter(novel.id, order));
    }
    const blocking = samples.flatMap((chapter) =>
      chapter.warningReasons.filter(
        (reason) =>
          reason.includes("bulunamadı") ||
          reason.includes("Paragraf sayıları birebir eşleşmiyor") ||
          reason.includes("oranı olağan") ||
          reason.includes("alınamadı")
      )
    );
    if (blocking.length) {
      throw new Error(
        `İlk bölümler yeterince uyuşmadı: ${Array.from(
          new Set(blocking)
        ).join(" ")}`
      );
    }
  } catch (error) {
    // Metadata and preparation diagnostics remain off-index so a retry can
    // continue without exposing a failed draft in the library.
    throw error;
  }
  await saveProgress(
    novel.id,
    novel.canonicalChapters[0]?.id ?? ""
  );
  await publishNovel(novel);
  return novel;
}

export async function prepareNextChapters(
  novelId: string,
  currentOrder: number
) {
  const novel = await getNovel(novelId);
  if (!novel) return;
  const targets = novel.canonicalChapters
    .filter(
      (chapter) =>
        chapter.order > currentOrder && chapter.order <= currentOrder + 5
    )
    .map((chapter) => chapter.order);
  for (let index = 0; index < targets.length; index += 2) {
    await Promise.allSettled(
      targets.slice(index, index + 2).map((order) =>
        prepareChapter(novelId, order)
      )
    );
  }
}

export async function recordChapterVisit(
  novelId: string,
  canonicalChapterId: string
) {
  return saveProgress(novelId, canonicalChapterId);
}
