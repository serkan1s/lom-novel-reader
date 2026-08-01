import { contentHash } from "../sources/clean";
import { fetchChapterReference } from "../sources";
import type { SourceChapter } from "../sources/types";
import { getNovelChapter } from "./catalog";
import type {
  ChapterLanguage,
  ChapterRecord,
  NovelRecord,
  SourceChapterRef,
} from "./types";
import { validateBilingualChapter } from "./validation";

const VALIDATOR_VERSION = "alignment-v4" as const;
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

export async function fetchRuntimeChapter(novel: NovelRecord, order: number) {
  const canonical = getNovelChapter(novel, order);
  if (!canonical) throw new Error("Bölüm bulunamadı.");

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
