import {
  GENERATED_CATALOG_META,
  GENERATED_NOVEL_CATALOG,
} from "../../generated/catalog.generated";
import type {
  CanonicalChapter,
  NovelRecord,
} from "./types";

export type VerifiedNovelCatalogItem = {
  id: string;
  title: string;
  titleTr: string;
  author: string;
  totalChapters: number;
  status: NovelRecord["status"];
  englishSource: "novel-bin" | "novel-full";
  turkishSource: "novel-oku-tr" | "novel-gecesi";
  englishSlug: string;
  turkishSlug: string;
  turkishChapterPad?: number;
  verificationStatus?: "ready" | "warning";
};

export const VERIFIED_NOVEL_CATALOG =
  GENERATED_NOVEL_CATALOG as unknown as VerifiedNovelCatalogItem[];
export const VERIFIED_NOVEL_CATALOG_META = GENERATED_CATALOG_META;

const PUBLISHED_AT = "2026-08-01T00:00:00.000Z";

function catalogSignature(item: VerifiedNovelCatalogItem) {
  return [
    item.title,
    item.titleTr,
    item.author,
    item.totalChapters,
    item.status,
    item.englishSource,
    item.englishSlug,
    item.turkishSource,
    item.turkishSlug,
    item.turkishChapterPad ?? 0,
  ].join(":");
}

function normalizeCatalogSearch(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function searchVerifiedCatalog(query: string) {
  const normalizedQuery = normalizeCatalogSearch(query);
  if (!normalizedQuery) return VERIFIED_NOVEL_CATALOG;
  return VERIFIED_NOVEL_CATALOG.filter((novel) =>
    [novel.title, novel.titleTr, novel.author].some((value) =>
      normalizeCatalogSearch(value).includes(normalizedQuery)
    )
  );
}

export function canonicalChapterId(novelId: string, order: number) {
  return `${novelId}-chapter-${order}`;
}

function catalogChapter(novel: NovelRecord, order: number): CanonicalChapter {
  const englishSlug = novel.sourceNovelIds.en!;
  const englishSource = novel.catalogSources!.en;
  const turkishSlug = novel.sourceNovelIds.tr!;
  const turkishSource = novel.catalogSources!.tr;
  const paddedOrder = String(order).padStart(
    novel.catalogSources?.trChapterPad ?? 0,
    "0"
  );
  const turkishUrl =
    turkishSource === "novel-oku-tr"
      ? `https://novelokutr.net/novel/${turkishSlug}/bolum-${paddedOrder}/`
      : `https://www.novelgecesi.com/${turkishSlug}/${order}`;
  const englishUrl =
    englishSource === "novel-full"
      ? `https://novelfull.com/${englishSlug}.html?page=${Math.ceil(
          order / 50
        )}`
      : `https://www.novelbin.cc/book/${englishSlug}/chapter-${order}`;

  return {
    id: canonicalChapterId(novel.id, order),
    order,
    title: `Chapter ${order}`,
    enRefs: [
      {
        source: englishSource,
        sourceId: `${englishSlug}:${order}`,
        number: order,
        title: `Chapter ${order}`,
        url: englishUrl,
      },
    ],
    trRefs: [
      {
        source: turkishSource,
        sourceId: `${turkishSlug}:${order}`,
        number: order,
        title: `Bölüm ${order}`,
        url: turkishUrl,
      },
    ],
  };
}

export function getNovelChapter(novel: NovelRecord, order: number) {
  if (
    !Number.isInteger(order) ||
    order < 1 ||
    order > novel.totalChapters
  ) {
    return undefined;
  }
  if (
    (novel.catalogVersion === 2 || novel.catalogVersion === 3) &&
    novel.catalogSources
  ) {
    return catalogChapter(novel, order);
  }
  return novel.canonicalChapters.find((chapter) => chapter.order === order);
}

export function chapterOrderFromId(
  novel: NovelRecord,
  canonicalId: string
) {
  const existing = novel.canonicalChapters.find(
    (chapter) => chapter.id === canonicalId
  );
  if (existing) return existing.order;

  const prefix = `${novel.id}-chapter-`;
  if (!canonicalId.startsWith(prefix)) return undefined;
  const order = Number(canonicalId.slice(prefix.length));
  return Number.isInteger(order) &&
    order >= 1 &&
    order <= novel.totalChapters
    ? order
    : undefined;
}

export function createCatalogNovel(
  item: VerifiedNovelCatalogItem
): NovelRecord {
  return {
    id: item.id,
    slug: item.id,
    title: item.title,
    titleEn: item.title,
    titleTr: item.titleTr,
    author: item.author,
    totalChapters: item.totalChapters,
    status: item.status,
    sourceRoots: {
      en:
        item.englishSource === "novel-full"
          ? `https://novelfull.com/${item.englishSlug}.html`
          : `https://www.novelbin.cc/book/${item.englishSlug}/`,
      tr:
        item.turkishSource === "novel-oku-tr"
          ? `https://novelokutr.net/novel/${item.turkishSlug}/`
          : `https://www.novelgecesi.com/${item.turkishSlug}`,
    },
    sourceNovelIds: {
      en: item.englishSlug,
      tr: item.turkishSlug,
    },
    canonicalChapters: [],
    catalogVersion: 3,
    catalogSignature: catalogSignature(item),
    catalogSources: {
      en: item.englishSource,
      tr: item.turkishSource,
      trChapterPad: item.turkishChapterPad,
    },
    createdAt: PUBLISHED_AT,
    updatedAt: VERIFIED_NOVEL_CATALOG_META.generatedAt,
  };
}
