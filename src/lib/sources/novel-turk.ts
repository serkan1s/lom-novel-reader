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

const ROOT = "https://novelturk.com";

type SearchItem = {
  id: number;
  title?: { rendered?: string };
  link?: string;
};

type ChapterApiItem = {
  title?: { rendered?: string };
  content?: { rendered?: string };
  link?: string;
};

function decodeHtmlText(value: string) {
  const $ = cheerio.load(`<div id="decoded">${value || ""}</div>`);
  return $("#decoded").text().replace(/\s+/g, " ").trim();
}

function readStructuredAuthor(html: string) {
  const $ = cheerio.load(html);
  for (const script of $('script[type="application/ld+json"]').toArray()) {
    try {
      const data = JSON.parse($(script).text()) as Record<string, unknown>;
      const author = data.author;
      if (typeof author === "string") return author;
      if (
        author &&
        typeof author === "object" &&
        "name" in author &&
        typeof author.name === "string"
      ) {
        return author.name;
      }
    } catch {
      // Other JSON-LD blocks on the page are allowed to be malformed.
    }
  }
  return "";
}

export const novelTurkAdapter: NovelSourceAdapter = {
  key: "novel-turk",

  async searchNovel(query: string) {
    const raw = await fetchSourceText(
      `${ROOT}/wp-json/wp/v2/novel?search=${encodeURIComponent(
        query
      )}&per_page=6&_fields=id,title,link&orderby=relevance`
    );
    let items: SearchItem[];
    try {
      items = JSON.parse(raw) as SearchItem[];
    } catch {
      throw new SourceFetchError(
        "Novel Türk arama yanıtı okunamadı.",
        "invalid-content"
      );
    }
    return items
      .map((item) => {
        const title = decodeHtmlText(item.title?.rendered ?? "");
        return {
          source: "novel-turk" as const,
          sourceId: String(item.id),
          title,
          url: item.link ?? `${ROOT}/?p=${item.id}`,
          score: titleScore(query, title),
        };
      })
      .filter((candidate) => candidate.title && candidate.score >= 0.35)
      .sort((a, b) => b.score - a.score);
  },

  async getNovel(candidate: NovelCandidate): Promise<SourceNovel> {
    const html = await fetchSourceText(candidate.url);
    const $ = cheerio.load(html);
    const title =
      $("h1.nt-text-2xl").first().text().replace(/\s+/g, " ").trim() ||
      candidate.title;
    const pageText = $("main").text().replace(/\s+/g, " ");
    const status = /Tamamlandı/i.test(pageText)
      ? "completed"
      : /Devam Ediyor/i.test(pageText)
        ? "ongoing"
        : "unknown";
    const author = readStructuredAuthor(html) || "Bilinmeyen yazar";
    const chapterByNumber = new Map<number, SourceChapterRef>();

    $("a.eph-num").each((_, link) => {
      const node = $(link);
      const href = node.attr("href") ?? "";
      const label = node.text().replace(/\s+/g, " ").trim();
      const numberMatch =
        label.match(/Bölüm\s*(\d+)/i) ?? href.match(/-bolum-(\d+)\/?$/i);
      if (!numberMatch) return;
      const number = Number(numberMatch[1]);
      if (!chapterByNumber.has(number)) {
        chapterByNumber.set(number, {
          source: "novel-turk",
          sourceId: node.attr("data-chapter-id") ?? `${number}`,
          number,
          title: label || `Bölüm ${number}`,
          url: new URL(href, ROOT).toString(),
        });
      }
    });

    const chapters = Array.from(chapterByNumber.values()).sort(
      (a, b) => a.number - b.number
    );
    if (!chapters.length) {
      throw new SourceFetchError(
        "Novel Türk bölüm listesi okunamadı.",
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
    const raw = await fetchSourceText(
      `${ROOT}/wp-json/wp/v2/chapter/${encodeURIComponent(reference.sourceId)}`
    );
    let item: ChapterApiItem;
    try {
      item = JSON.parse(raw) as ChapterApiItem;
    } catch {
      throw new SourceFetchError(
        "Novel Türk bölüm yanıtı okunamadı.",
        "invalid-content"
      );
    }
    const contentHtml = sanitizeStoryHtml(item.content?.rendered ?? "");
    if (!contentHtml) {
      throw new SourceFetchError(
        "Novel Türk bölümü temizlendikten sonra boş kaldı.",
        "invalid-content"
      );
    }
    return {
      source: "novel-turk",
      heading: decodeHtmlText(item.title?.rendered ?? reference.title),
      contentHtml,
      sourceUrl: item.link ?? reference.url,
    };
  },
};
