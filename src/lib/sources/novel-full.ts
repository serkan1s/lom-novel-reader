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

const ROOT = "https://novelfull.com";
const CHAPTERS_PER_PAGE = 50;
const chapterListCache = new Map<string, Promise<string[]>>();

function absoluteUrl(value: string) {
  return new URL(value, ROOT).toString();
}

function sourceIdFromUrl(url: string) {
  return new URL(url).pathname.match(/^\/([^/]+)\.html$/)?.[1] ??
    normalizeTitle(url);
}

function bookPageUrl(bookUrl: string, order: number) {
  const pageUrl = new URL(bookUrl);
  pageUrl.searchParams.set(
    "page",
    String(Math.ceil(order / CHAPTERS_PER_PAGE))
  );
  return pageUrl.toString();
}

function chapterLinks(html: string) {
  const $ = cheerio.load(html);
  return $(".list-chapter a")
    .map((_, link) => absoluteUrl($(link).attr("href") ?? ""))
    .get()
    .filter((url) => new URL(url).pathname.includes("/chapter-") ||
      new URL(url).pathname.endsWith("/era-afterword.html"));
}

function cachedChapterLinks(pageUrl: string) {
  const existing = chapterListCache.get(pageUrl);
  if (existing) return existing;
  if (chapterListCache.size >= 100) chapterListCache.clear();
  const request = fetchSourceText(pageUrl)
    .then(chapterLinks)
    .catch((error) => {
      chapterListCache.delete(pageUrl);
      throw error;
    });
  chapterListCache.set(pageUrl, request);
  return request;
}

async function resolveChapterUrl(reference: SourceChapterRef) {
  const referenceUrl = new URL(reference.url);
  if (!referenceUrl.searchParams.has("page")) return reference.url;

  const links = await cachedChapterLinks(reference.url);
  const chapterUrl = links[(reference.number - 1) % CHAPTERS_PER_PAGE];
  if (!chapterUrl) {
    throw new SourceFetchError(
      `NovelFull bölüm ${reference.number} bağlantısını liste sayfasında bulamadı.`,
      "not-found"
    );
  }
  return chapterUrl;
}

export const novelFullAdapter: NovelSourceAdapter = {
  key: "novel-full",

  async searchNovel(query: string) {
    const html = await fetchSourceText(
      `${ROOT}/search?keyword=${encodeURIComponent(query)}`
    );
    const $ = cheerio.load(html);
    const seen = new Set<string>();
    return $("h3.truyen-title a, h3 a[href$='.html']")
      .map((_, link) => {
        const node = $(link);
        const title =
          node.attr("title")?.trim() ||
          node.text().replace(/\s+/g, " ").trim();
        const url = absoluteUrl(node.attr("href") ?? "");
        if (!title || seen.has(url)) return null;
        seen.add(url);
        return {
          source: "novel-full" as const,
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
      .sort((left, right) => right.score - left.score)
      .slice(0, 6);
  },

  async getNovel(candidate: NovelCandidate): Promise<SourceNovel> {
    const firstPageUrl = bookPageUrl(candidate.url, 1);
    const html = await fetchSourceText(firstPageUrl);
    const $ = cheerio.load(html);
    const title =
      $("h3.title").first().text().replace(/\s+/g, " ").trim() ||
      $('meta[property="og:title"]').attr("content")?.trim() ||
      candidate.title;
    const author =
      $('a[href*="/author/"]').first().text().replace(/\s+/g, " ").trim() ||
      "Bilinmeyen yazar";
    const pageText = $(".info").text().replace(/\s+/g, " ");
    const status = /completed/i.test(pageText)
      ? "completed"
      : /ongoing/i.test(pageText)
        ? "ongoing"
        : "unknown";
    const pageNumbers = $("a[data-page]")
      .map((_, link) => Number($(link).attr("data-page")) + 1)
      .get()
      .filter((page) => Number.isInteger(page) && page > 0);
    const lastPage = Math.max(1, ...pageNumbers);
    const lastPageUrl = bookPageUrl(candidate.url, lastPage * CHAPTERS_PER_PAGE);
    const lastLinks =
      lastPage === 1
        ? chapterLinks(html)
        : await cachedChapterLinks(lastPageUrl);
    const totalChapters =
      (lastPage - 1) * CHAPTERS_PER_PAGE + lastLinks.length;
    if (!totalChapters) {
      throw new SourceFetchError(
        "NovelFull bölüm listesi okunamadı.",
        "invalid-content"
      );
    }

    const chapters = Array.from({ length: totalChapters }, (_, index) => {
      const number = index + 1;
      return {
        source: "novel-full" as const,
        sourceId: `${candidate.sourceId}:${number}`,
        number,
        title: `Chapter ${number}`,
        url: bookPageUrl(candidate.url, number),
      };
    });
    return { ...candidate, title, author, status, chapters };
  },

  async getChapter(reference: SourceChapterRef): Promise<SourceChapter> {
    const chapterUrl = await resolveChapterUrl(reference);
    const html = await fetchSourceText(chapterUrl);
    const $ = cheerio.load(html);
    const container = $("#chapter-content").first();
    if (!container.length) {
      throw new SourceFetchError(
        "NovelFull hikâye alanı bulunamadı.",
        "invalid-content"
      );
    }
    container.find("script, style, iframe, ins, nav, aside").remove();
    const contentHtml = sanitizeStoryHtml(container.html() ?? "");
    if (!contentHtml) {
      throw new SourceFetchError(
        "NovelFull bölümü temizlendikten sonra boş kaldı.",
        "invalid-content"
      );
    }
    return {
      source: "novel-full",
      heading:
        $(".chapter-text").first().text().replace(/\s+/g, " ").trim() ||
        $("h2").first().text().replace(/\s+/g, " ").trim() ||
        reference.title,
      contentHtml,
      sourceUrl: chapterUrl,
    };
  },
};
