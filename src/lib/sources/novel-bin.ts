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

const ROOT = "https://www.novelbin.cc";

function absoluteUrl(value: string) {
  return new URL(value, ROOT).toString();
}

function sourceIdFromUrl(url: string) {
  return url.match(/\/book\/([^/]+)/)?.[1] ?? normalizeTitle(url);
}

function displayTitle(value: string) {
  return value.replace(/\s+Novel$/i, "").trim();
}

export const novelBinAdapter: NovelSourceAdapter = {
  key: "novel-bin",

  async searchNovel(query: string) {
    const html = await fetchSourceText(
      `${ROOT}/search?keyword=${encodeURIComponent(query)}`
    );
    const $ = cheerio.load(html);
    const seen = new Set<string>();
    return $("h3.novel-title a")
      .map((_, link) => {
        const node = $(link);
        const rawTitle =
          node.attr("title")?.trim() ||
          node.text().replace(/\s+/g, " ").trim();
        const title = displayTitle(rawTitle);
        const url = absoluteUrl(node.attr("href") ?? "");
        if (!title || seen.has(url)) return null;
        seen.add(url);
        return {
          source: "novel-bin" as const,
          sourceId: sourceIdFromUrl(url),
          title,
          url,
          score: titleScore(query, title),
        };
      })
      .get()
      .filter(
        (candidate): candidate is NonNullable<typeof candidate> =>
          Boolean(candidate?.title && candidate.score >= 0.35)
      )
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
  },

  async getNovel(candidate: NovelCandidate): Promise<SourceNovel> {
    const html = await fetchSourceText(candidate.url);
    const $ = cheerio.load(html);
    const title = displayTitle(
      $("h1").first().text().replace(/\s+/g, " ").trim() || candidate.title
    );
    const author =
      $('meta[property="og:novel:author"]').attr("content")?.trim() ||
      "Bilinmeyen yazar";
    const rawStatus =
      $('meta[property="og:novel:status"]').attr("content") ?? "";
    const status = /completed/i.test(rawStatus)
      ? "completed"
      : /ongoing/i.test(rawStatus)
        ? "ongoing"
        : "unknown";
    const chapterByNumber = new Map<number, SourceChapterRef>();

    $('a[href*="/chapter-"]').each((_, link) => {
      const node = $(link);
      const url = absoluteUrl(node.attr("href") ?? "");
      const numberMatch = new URL(url).pathname.match(/\/chapter-(\d+)(?:-|\/|$)/i);
      if (!numberMatch) return;
      const number = Number(numberMatch[1]);
      if (chapterByNumber.has(number)) return;
      chapterByNumber.set(number, {
        source: "novel-bin",
        sourceId: `${candidate.sourceId}:${number}`,
        number,
        title:
          node.attr("title")?.trim() ||
          node.text().replace(/\s+/g, " ").trim() ||
          `Chapter ${number}`,
        url,
      });
    });

    const chapters = Array.from(chapterByNumber.values()).sort(
      (a, b) => a.number - b.number
    );
    if (!chapters.length) {
      throw new SourceFetchError(
        "NovelBin bölüm listesi okunamadı.",
        "invalid-content"
      );
    }
    return { ...candidate, title, author, status, chapters };
  },

  async getChapter(reference: SourceChapterRef): Promise<SourceChapter> {
    const html = await fetchSourceText(reference.url);
    const $ = cheerio.load(html);
    const container = $("#chr-content").first();
    if (!container.length) {
      throw new SourceFetchError(
        "NovelBin hikâye alanı bulunamadı.",
        "invalid-content"
      );
    }
    container.find("script, style, iframe, ins").remove();
    const contentHtml = sanitizeStoryHtml(container.html() ?? "");
    if (!contentHtml) {
      throw new SourceFetchError(
        "NovelBin bölümü temizlendikten sonra boş kaldı.",
        "invalid-content"
      );
    }
    return {
      source: "novel-bin",
      heading:
        $("h2").first().text().replace(/\s+/g, " ").trim() || reference.title,
      contentHtml,
      sourceUrl: reference.url,
    };
  },
};
