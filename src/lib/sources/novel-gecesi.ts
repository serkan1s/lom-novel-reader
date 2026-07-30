import * as cheerio from "cheerio";
import type {
  NovelCandidate,
  SourceChapterRef,
} from "../library/types";
import { normalizeTitle, sanitizeStoryHtml, titleScore } from "./clean";
import { fetchSourceText, SourceFetchError } from "./http";
import type {
  NovelSourceAdapter,
  SourceChapter,
  SourceNovel,
} from "./types";

const ROOT = "https://www.novelgecesi.com";

type SearchItem = {
  name?: string;
  author?: string;
  urlFormat?: string;
};

type ChapterListItem = {
  chapter?: string;
  title?: string;
  url?: string;
};

function absoluteUrl(value: string) {
  return new URL(value, ROOT).toString();
}

export const novelGecesiAdapter: NovelSourceAdapter = {
  key: "novel-gecesi",

  async searchNovel(query: string) {
    const raw = await fetchSourceText(
      `${ROOT}/search?q=${encodeURIComponent(query)}`
    );
    let items: SearchItem[];
    try {
      items = JSON.parse(raw) as SearchItem[];
    } catch {
      throw new SourceFetchError(
        "Novel Gecesi arama yanıtı okunamadı.",
        "invalid-content"
      );
    }
    return items
      .map((item) => {
        const title = item.name?.replace(/\s+/g, " ").trim() ?? "";
        const sourceId = item.urlFormat?.trim() ?? normalizeTitle(title);
        return {
          source: "novel-gecesi" as const,
          sourceId,
          title,
          url: absoluteUrl(`/${sourceId}`),
          score: titleScore(query, title),
        };
      })
      .filter((candidate) => candidate.title && candidate.score >= 0.35)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
  },

  async getNovel(candidate: NovelCandidate): Promise<SourceNovel> {
    const [html, chapterRaw] = await Promise.all([
      fetchSourceText(candidate.url),
      fetchSourceText(
        `${ROOT}/api/series/${encodeURIComponent(candidate.sourceId)}/chapters`
      ),
    ]);
    const $ = cheerio.load(html);
    let chapterItems: ChapterListItem[];
    try {
      const parsed = JSON.parse(chapterRaw) as { chapters?: ChapterListItem[] };
      chapterItems = parsed.chapters ?? [];
    } catch {
      throw new SourceFetchError(
        "Novel Gecesi bölüm listesi okunamadı.",
        "invalid-content"
      );
    }
    const title =
      $("h1.series-title").first().text().replace(/\s+/g, " ").trim() ||
      candidate.title;
    const author =
      $('[itemprop="author"]').first().text().replace(/\s+/g, " ").trim() ||
      "Bilinmeyen yazar";
    const pageStatus = $(".series-status")
      .first()
      .text()
      .replace(/\s+/g, " ")
      .trim();
    const status = /tamamlandı/i.test(pageStatus)
      ? "completed"
      : /devam/i.test(pageStatus)
        ? "ongoing"
        : "unknown";
    const chapterByNumber = new Map<number, SourceChapterRef>();

    for (const chapter of chapterItems) {
      const number = Number(chapter.chapter);
      if (!Number.isInteger(number) || number < 1 || chapterByNumber.has(number)) {
        continue;
      }
      chapterByNumber.set(number, {
        source: "novel-gecesi",
        sourceId: `${candidate.sourceId}:${number}`,
        number,
        title: chapter.title?.trim()
          ? `Bölüm ${number}: ${chapter.title.trim()}`
          : `Bölüm ${number}`,
        url: absoluteUrl(chapter.url ?? `/${candidate.sourceId}/${number}`),
      });
    }

    const chapters = Array.from(chapterByNumber.values()).sort(
      (a, b) => a.number - b.number
    );
    if (!chapters.length) {
      throw new SourceFetchError(
        "Novel Gecesi bölüm listesi boş döndü.",
        "invalid-content"
      );
    }
    return { ...candidate, title, author, status, chapters };
  },

  async getChapter(reference: SourceChapterRef): Promise<SourceChapter> {
    const html = await fetchSourceText(reference.url);
    const $ = cheerio.load(html);
    const container = $("article#novel-content").first();
    if (!container.length) {
      throw new SourceFetchError(
        "Novel Gecesi hikâye alanı bulunamadı.",
        "invalid-content"
      );
    }
    container.find("script, style, iframe, ins, nav, aside").remove();
    const contentHtml = sanitizeStoryHtml(container.html() ?? "");
    if (!contentHtml) {
      throw new SourceFetchError(
        "Novel Gecesi bölümü temizlendikten sonra boş kaldı.",
        "invalid-content"
      );
    }
    return {
      source: "novel-gecesi",
      heading:
        $("#chapter-title").text().replace(/\s+/g, " ").trim() ||
        reference.title,
      contentHtml,
      sourceUrl: reference.url,
    };
  },
};
