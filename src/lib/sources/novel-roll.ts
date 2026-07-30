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

const ROOT = "https://novelroll.com";

type JsonLdBook = {
  "@type"?: string;
  name?: string;
  hasPart?: Array<{
    name?: string;
    position?: number | string;
    url?: string;
  }>;
};

function absoluteUrl(value: string) {
  return new URL(value, ROOT).toString();
}

function sourceIdFromUrl(url: string) {
  return url.match(/\/book\/([^/?#]+)/)?.[1] ?? normalizeTitle(url);
}

function readJsonLdBooks(html: string) {
  const $ = cheerio.load(html);
  const books: JsonLdBook[] = [];
  $('script[type="application/ld+json"]').each((_, script) => {
    try {
      const data = JSON.parse($(script).text()) as
        | JsonLdBook
        | { "@graph"?: JsonLdBook[] };
      const nodes =
        "@graph" in data ? data["@graph"] ?? [] : [data as JsonLdBook];
      books.push(...nodes.filter((node) => node["@type"] === "Book"));
    } catch {
      // A malformed analytics JSON block must not hide valid page content.
    }
  });
  return books;
}

export const novelRollAdapter: NovelSourceAdapter = {
  key: "novel-roll",

  async searchNovel(query: string) {
    const html = await fetchSourceText(
      `${ROOT}/book?q=${encodeURIComponent(query)}`
    );
    const $ = cheerio.load(html);
    const candidates: NovelCandidate[] = [];
    const seen = new Set<string>();

    $('a[href^="/book/"][title]').each((_, link) => {
      const node = $(link);
      const url = absoluteUrl(node.attr("href") ?? "");
      const pathname = new URL(url).pathname;
      if (!/^\/book\/[^/]+\/?$/.test(pathname) || seen.has(url)) return;
      const title = node.attr("title")?.replace(/\s+/g, " ").trim() ?? "";
      if (!title) return;
      seen.add(url);
      candidates.push({
        source: "novel-roll",
        sourceId: sourceIdFromUrl(url),
        title,
        url,
        score: titleScore(query, title),
      });
    });

    return candidates
      .filter((candidate) => candidate.score >= 0.35)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
  },

  async getNovel(candidate: NovelCandidate): Promise<SourceNovel> {
    const url = new URL(candidate.url);
    url.searchParams.set("toc", "");
    const html = await fetchSourceText(url.toString());
    const $ = cheerio.load(html);
    const book = readJsonLdBooks(html).find((item) => item.hasPart?.length);
    const title =
      $("h1").first().text().replace(/\s+/g, " ").trim() ||
      book?.name?.trim() ||
      candidate.title;
    const pageStatus = $('a[href*="status"]')
      .first()
      .text()
      .replace(/\s+/g, " ")
      .trim();
    const status = /finished|completed/i.test(pageStatus)
      ? "completed"
      : /ongoing/i.test(pageStatus)
        ? "ongoing"
        : "unknown";
    const chapterByNumber = new Map<number, SourceChapterRef>();

    for (const chapter of book?.hasPart ?? []) {
      const number = Number(chapter.position);
      if (!Number.isInteger(number) || number < 1 || !chapter.url) continue;
      if (chapterByNumber.has(number)) continue;
      const chapterUrl = absoluteUrl(chapter.url);
      chapterByNumber.set(number, {
        source: "novel-roll",
        sourceId:
          chapterUrl.match(/\/([^/]+)$/)?.[1] ??
          `${candidate.sourceId}:${number}`,
        number,
        title: chapter.name?.replace(/\s+/g, " ").trim() || `Chapter ${number}`,
        url: chapterUrl,
      });
    }

    const chapters = Array.from(chapterByNumber.values()).sort(
      (a, b) => a.number - b.number
    );
    if (!chapters.length) {
      throw new SourceFetchError(
        "NovelRoll bölüm listesi okunamadı.",
        "invalid-content"
      );
    }
    return {
      ...candidate,
      title,
      author: "Bilinmeyen yazar",
      status,
      chapters,
    };
  },

  async getChapter(reference: SourceChapterRef): Promise<SourceChapter> {
    const html = await fetchSourceText(reference.url);
    const $ = cheerio.load(html);
    const container = $("article.prose").first();
    if (!container.length) {
      throw new SourceFetchError(
        "NovelRoll hikâye alanı bulunamadı.",
        "invalid-content"
      );
    }
    container
      .find("#end-of-chapter, script, style, form, button, nav, aside")
      .remove();
    container
      .find("p")
      .filter((_, paragraph) => /^end of chapter$/i.test($(paragraph).text().trim()))
      .remove();
    const firstParagraph = container.find("p").first();
    if (/^chapter\s+\d+\b/i.test(firstParagraph.text().trim())) {
      firstParagraph.remove();
    }
    const contentHtml = sanitizeStoryHtml(container.html() ?? "");
    if (!contentHtml) {
      throw new SourceFetchError(
        "NovelRoll bölümü temizlendikten sonra boş kaldı.",
        "invalid-content"
      );
    }
    return {
      source: "novel-roll",
      heading:
        $("h1").first().text().replace(/\s+/g, " ").trim() || reference.title,
      contentHtml,
      sourceUrl: reference.url,
    };
  },
};
