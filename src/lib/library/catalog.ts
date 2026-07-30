import type { NovelRecord } from "./types";

export type VerifiedNovelCatalogItem = {
  id: string;
  title: string;
  author: string;
  totalChapters: number;
  status: NovelRecord["status"];
  englishSlug: string;
  turkishSlug: string;
};

export const VERIFIED_NOVEL_CATALOG: VerifiedNovelCatalogItem[] = [
  {
    id: "the-perfect-run",
    title: "The Perfect Run",
    author: "Maxime J. Durand (Void Herald)",
    totalChapters: 130,
    status: "completed",
    englishSlug: "the-perfect-run-novel",
    turkishSlug: "the-perfect-run",
  },
  {
    id: "absolute-sword-sense",
    title: "Absolute Sword Sense",
    author: "Hanjung Moonnight",
    totalChapters: 356,
    status: "completed",
    englishSlug: "absolute-sword-sense-2",
    turkishSlug: "absolute-sword-sense",
  },
  {
    id: "invincible-mumu",
    title: "Invincible Mumu",
    author: "Hanjung Moonnight",
    totalChapters: 177,
    status: "ongoing",
    englishSlug: "invincible-mumu-2",
    turkishSlug: "invincible-mumu",
  },
  {
    id: "myst-might-mayhem",
    title: "Myst, Might, Mayhem",
    author: "Midwinter Moonlight",
    totalChapters: 526,
    status: "ongoing",
    englishSlug: "myst-might-mayhem-2",
    turkishSlug: "myst-might-mayhem",
  },
  {
    id: "the-beginning-after-the-end",
    title: "The Beginning After the End",
    author: "TurtleMe",
    totalChapters: 509,
    status: "ongoing",
    englishSlug: "the-beginning-after-the-end-2",
    turkishSlug: "the-beginning-after-the-end",
  },
  {
    id: "cultivation-online",
    title: "Cultivation Online",
    author: "MyLittleBrother",
    totalChapters: 129,
    status: "ongoing",
    englishSlug: "cultivation-online-novel",
    turkishSlug: "cultivation-online",
  },
  {
    id: "kill-the-sun",
    title: "Kill the Sun",
    author: "Warmaisach",
    totalChapters: 992,
    status: "completed",
    englishSlug: "kill-the-sun-novel",
    turkishSlug: "kill-the-sun",
  },
  {
    id: "cursed-immortality",
    title: "Cursed Immortality",
    author: "Wahi",
    totalChapters: 1206,
    status: "ongoing",
    englishSlug: "cursed-immortality-2",
    turkishSlug: "cursed-immortality",
  },
];

const PUBLISHED_AT = "2026-07-31T00:00:00.000Z";

export function createCatalogNovel(
  item: VerifiedNovelCatalogItem
): NovelRecord {
  return {
    id: item.id,
    slug: item.id,
    title: item.title,
    titleEn: item.title,
    titleTr: item.title,
    author: item.author,
    totalChapters: item.totalChapters,
    status: item.status,
    sourceRoots: {
      en: `https://www.novelbin.cc/book/${item.englishSlug}/`,
      tr: `https://www.novelgecesi.com/${item.turkishSlug}`,
    },
    sourceNovelIds: {
      en: item.englishSlug,
      tr: item.turkishSlug,
    },
    canonicalChapters: Array.from(
      { length: item.totalChapters },
      (_, index) => {
        const order = index + 1;
        return {
          id: `${item.id}-chapter-${order}`,
          order,
          title: `Chapter ${order}`,
          enRefs: [
            {
              source: "novel-bin" as const,
              sourceId: `${item.englishSlug}:${order}`,
              number: order,
              title: `Chapter ${order}`,
              url: `https://www.novelbin.cc/book/${item.englishSlug}/chapter-${order}`,
            },
          ],
          trRefs: [
            {
              source: "novel-gecesi" as const,
              sourceId: `${item.turkishSlug}:${order}`,
              number: order,
              title: `Bölüm ${order}`,
              url: `https://www.novelgecesi.com/${item.turkishSlug}/${order}`,
            },
          ],
        };
      }
    ),
    catalogVersion: 1,
    createdAt: PUBLISHED_AT,
    updatedAt: PUBLISHED_AT,
  };
}
