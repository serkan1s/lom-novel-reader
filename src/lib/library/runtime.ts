import { createAlignedParagraphs } from "../align-paragraphs";
import { getSeedChapter } from "../seed-data";
import {
  contentHash,
  sanitizeStoryHtml,
} from "../sources/clean";
import {
  discoverNovel,
  fetchChapterReference,
} from "../sources";
import type {
  ChapterLanguage,
  ChapterRecord,
  NovelRecord,
  SourceChapterRef,
} from "./types";
import { validateBilingualChapter } from "./validation";

const VALIDATOR_VERSION = "alignment-v3" as const;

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
    const contentHtml = chapters.map((chapter) => chapter.contentHtml).join("\n");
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

async function prepareLegacyChapter(novel: NovelRecord, order: number) {
  const canonical = novel.canonicalChapters.find(
    (chapter) => chapter.order === order
  );
  if (!canonical) throw new Error("Bölüm bulunamadı.");

  const seed = await getSeedChapter(order);
  if (!seed) throw new Error("Bu bölüm henüz mevcut seed verisinde bulunamadı.");

  const enHtml = sanitizeStoryHtml(seed.en.contentHtml);
  const trHtml = sanitizeStoryHtml(seed.tr.contentHtml);
  const validation = validateBilingualChapter(enHtml, trHtml);
  const warningReasons = [
    seed.en.errorMessage,
    seed.tr.errorMessage,
    ...validation.warningReasons,
  ].filter((reason): reason is string => Boolean(reason));

  return {
    novelId: novel.id,
    canonicalChapterId: canonical.id,
    order,
    status: warningReasons.length ? "warning" : "ready",
    warningReasons,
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
  } satisfies ChapterRecord;
}

export async function fetchRuntimeChapter(novel: NovelRecord, order: number) {
  const canonical = novel.canonicalChapters.find(
    (chapter) => chapter.order === order
  );
  if (!canonical) throw new Error("Bölüm bulunamadı.");
  if (novel.legacySeed) return prepareLegacyChapter(novel, order);

  const [en, tr] = await Promise.all([
    fetchLanguage(canonical.enRefs, canonical.title, novel.sourceRoots.en),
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

  const validation = validateBilingualChapter(en.contentHtml, tr.contentHtml);
  const warningReasons = [
    en.errorMessage,
    tr.errorMessage,
    ...validation.warningReasons,
  ].filter((reason): reason is string => Boolean(reason));

  return {
    novelId: novel.id,
    canonicalChapterId: canonical.id,
    order,
    status: warningReasons.length ? "warning" : "ready",
    warningReasons,
    en,
    tr,
    alignedParagraphs: validation.alignedParagraphs,
    validatorVersion: VALIDATOR_VERSION,
    preparedAt: new Date().toISOString(),
  } satisfies ChapterRecord;
}

export async function discoverRuntimeNovel(query: string) {
  const novel = await discoverNovel(query);
  const sampleOrders = novel.canonicalChapters
    .slice(0, 3)
    .map((chapter) => chapter.order);
  const chapters: ChapterRecord[] = [];

  for (const order of sampleOrders) {
    const chapter = await fetchRuntimeChapter(novel, order);
    if (chapter.status !== "ready") {
      throw new Error(
        `İlk bölümler yeterince uyuşmadı: ${chapter.warningReasons.join(" ")}`
      );
    }
    chapters.push(chapter);
  }

  return { novel, chapters };
}
