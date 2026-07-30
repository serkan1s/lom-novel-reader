import type { CanonicalChapter, NovelRecord } from "./types";

export const LEGACY_NOVEL_ID = "lord-of-mysteries";
const LEGACY_TOTAL = 1432;

function legacyCanonicalChapter(order: number): CanonicalChapter {
  return {
    id: `legacy-lom-${String(order).padStart(4, "0")}`,
    order,
    title: `Chapter ${order}`,
    enRefs: [],
    trRefs: [],
  };
}

export function createLegacyNovel(): NovelRecord {
  const timestamp = new Date(0).toISOString();
  return {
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
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}
