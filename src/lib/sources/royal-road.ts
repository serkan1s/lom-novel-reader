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

const ROOT = "https://www.royalroad.com";

function absoluteUrl(value: string) {
  return new URL(value, ROOT).toString();
}

function sourceIdFromUrl(url: string) {
  return url.match(/\/fiction\/(\d+)/)?.[1] ?? normalizeTitle(url);
}

export const royalRoadAdapter: NovelSourceAdapter = {
  key: "royal-road",

  async searchNovel(query: string) {
    const html = await fetchSourceText(
      `${ROOT}/fictions/search?title=${encodeURIComponent(query)}`
    );
    const $ = cheerio.load(html);
    const candidates = $(".fiction-title a")
      .map((_, link) => {
        const title = $(link).text().replace(/\s+/g, " ").trim();
        const url = absoluteUrl($(link).attr("href") ?? "");
        return {
          source: "royal-road" as const,
          sourceId: sourceIdFromUrl(url),
          title,
          url,
          score: titleScore(query, title),
        };
      })
      .get()
      .filter((candidate) => candidate.title && candidate.score >= 0.35);
    return candidates.sort((a, b) => b.score - a.score).slice(0, 6);
  },

  async getNovel(candidate: NovelCandidate): Promise<SourceNovel> {
    const html = await fetchSourceText(candidate.url);
    const $ = cheerio.load(html);
    const title =
      $(".fic-title h1").first().text().replace(/\s+/g, " ").trim() ||
      candidate.title;
    const author =
      $(".fic-title h4 a").first().text().replace(/\s+/g, " ").trim() ||
      "Bilinmeyen yazar";
    const pageText = $(".fiction-info").text().toLocaleLowerCase("en");
    const status = pageText.includes("completed")
      ? "completed"
      : pageText.includes("ongoing")
        ? "ongoing"
        : "unknown";
    const chapterByNumber = new Map<number, SourceChapterRef>();

    $(".chapter-row").each((_, row) => {
      const link = $(row).find("a").first();
      const chapterTitle = link.text().replace(/\s+/g, " ").trim();
      const numberMatch = chapterTitle.match(/^(\d+)\s*[:.\-]/);
      if (!numberMatch) return;
      const number = Number(numberMatch[1]);
      const url = absoluteUrl(link.attr("href") ?? "");
      const sourceId = url.match(/\/chapter\/(\d+)/)?.[1] ?? `${number}`;
      if (!chapterByNumber.has(number)) {
        chapterByNumber.set(number, {
          source: "royal-road",
          sourceId,
          number,
          title: chapterTitle,
          url,
        });
      }
    });

    const chapters = Array.from(chapterByNumber.values()).sort(
      (a, b) => a.number - b.number
    );
    if (!chapters.length) {
      throw new SourceFetchError(
        "Royal Road bölüm listesi okunamadı.",
        "invalid-content"
      );
    }
    return {
      ...candidate,
      title,
      author,
      status,
      chapters,
    };
  },

  async getChapter(reference: SourceChapterRef): Promise<SourceChapter> {
    const html = await fetchSourceText(reference.url);
    const $ = cheerio.load(html);
    const container = $(".chapter-inner.chapter-content").first();
    if (!container.length) {
      throw new SourceFetchError(
        "Royal Road hikâye alanı bulunamadı.",
        "invalid-content"
      );
    }

    let cutRemainder = false;
    container.children().each((_, child) => {
      const node = $(child);
      const text = node.text().replace(/\s+/g, " ").trim();
      if (
        cutRemainder ||
        /^author['’]?s notes?/i.test(text)
      ) {
        cutRemainder = true;
        node.remove();
      }
    });
    // Royal Road uses <hr> for scene breaks inside the actual story. They are
    // visual separators, not a reliable end-of-chapter marker.
    container.find("hr").remove();
    container
      .find("p")
      .filter((_, paragraph) => {
        const text = $(paragraph).text().toLocaleLowerCase("en");
        return (
          text.includes("this story has been stolen") ||
          text.includes("report it on amazon") ||
          text.includes("support the author")
        );
      })
      .remove();

    const contentHtml = sanitizeStoryHtml(container.html() ?? "");
    if (!contentHtml) {
      throw new SourceFetchError(
        "Royal Road bölümü temizlendikten sonra boş kaldı.",
        "invalid-content"
      );
    }
    const heading =
      $("h1.font-white").first().text().replace(/\s+/g, " ").trim() ||
      reference.title;
    return {
      source: "royal-road",
      heading,
      contentHtml,
      sourceUrl: reference.url,
    };
  },
};
