import { createAlignedParagraphs } from "../align-paragraphs";
import { getSeedChapter } from "../seed-data";
import {
  contentHash,
  sanitizeStoryHtml,
} from "../sources/clean";
import {
  discoverNovelOptions,
  fetchChapterReference,
} from "../sources";
import type { SourceChapter } from "../sources/types";
import type {
  ChapterLanguage,
  ChapterRecord,
  NovelRecord,
  SourceChapterRef,
} from "./types";
import { validateBilingualChapter } from "./validation";

const VALIDATOR_VERSION = "alignment-v3" as const;
const chapterFetchCache = new Map<string, Promise<SourceChapter>>();

function fetchCachedReference(reference: SourceChapterRef) {
  const key = `${reference.source}:${reference.url}`;
  const cached = chapterFetchCache.get(key);
  if (cached) return cached;
  if (chapterFetchCache.size >= 300) chapterFetchCache.clear();
  const request = fetchChapterReference(reference).catch((error) => {
    chapterFetchCache.delete(key);
    throw error;
  });
  chapterFetchCache.set(key, request);
  return request;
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

  const errors: string[] = [];
  for (const reference of references) {
    try {
      const chapter = await fetchCachedReference(reference);
      return {
        heading: chapter.heading || fallbackHeading,
        contentHtml: chapter.contentHtml,
        sourceUrls: [chapter.sourceUrl],
        sourceHash: contentHash(chapter.contentHtml),
      } satisfies ChapterLanguage;
    } catch (error) {
      errors.push(
        error instanceof Error ? error.message : "Kaynak bölüm alınamadı."
      );
    }
  }
  return emptyLanguage(
    fallbackHeading,
    references.map((reference) => reference.url),
    Array.from(new Set(errors)).join(" · ")
  );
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
  const options = await discoverNovelOptions(query);
  const failures: string[] = [];

  for (const option of options) {
    if (option.sampleNovel.canonicalChapters.length < 3) {
      failures.push("Kaynakta kontrol için en az 3 bölüm yok.");
      continue;
    }
    const chapters: ChapterRecord[] = [];
    try {
      for (const order of [1, 2, 3]) {
        const chapter = await fetchRuntimeChapter(option.sampleNovel, order);
        if (chapter.status !== "ready") {
          throw new Error(chapter.warningReasons.join(" "));
        }
        chapters.push(chapter);
      }
      return { novel: option.novel, chapters };
    } catch (error) {
      failures.push(
        error instanceof Error ? error.message : "İlk bölümler uyuşmadı."
      );
    }
  }

  throw new Error(
    `İlk 3 bölümde birebir paragraf eşleşmesi bulunan bir kaynak çifti yok. ${
      Array.from(new Set(failures)).slice(0, 3).join(" ")
    }`.trim()
  );
}
