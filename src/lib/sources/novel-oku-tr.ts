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

const ROOT = "https://novelokutr.net";

function absoluteUrl(value: string) {
  return new URL(value, ROOT).toString();
}

function sourceIdFromUrl(url: string) {
  return url.match(/\/novel\/([^/]+)/)?.[1] ?? normalizeTitle(url);
}

function metadataValue(
  $: ReturnType<typeof cheerio.load>,
  label: RegExp
) {
  for (const item of $(".post-content_item").toArray()) {
    const node = $(item);
    const heading = node
      .find(".summary-heading")
      .text()
      .replace(/\s+/g, " ")
      .trim();
    if (!label.test(heading)) continue;
    return node
      .find(".summary-content")
      .text()
      .replace(/\s+/g, " ")
      .trim();
  }
  return "";
}

export const novelOkuTrAdapter: NovelSourceAdapter = {
  key: "novel-oku-tr",

  async searchNovel(query: string) {
    const html = await fetchSourceText(
      `${ROOT}/?s=${encodeURIComponent(query)}&post_type=wp-manga`
    );
    const $ = cheerio.load(html);
    const roots = new Map<string, string>();
    $('a[href*="/novel/"]').each((_, link) => {
      const node = $(link);
      const url = absoluteUrl(node.attr("href") ?? "");
      if (!/^\/novel\/[^/]+\/?$/.test(new URL(url).pathname)) return;
      const title = node.text().replace(/\s+/g, " ").trim();
      if (title && !roots.has(url)) roots.set(url, title);
    });

    const candidates = await Promise.all(
      Array.from(roots.entries())
        .slice(0, 6)
        .map(async ([url, resultTitle]) => {
          const detailHtml = await fetchSourceText(url);
          const detail = cheerio.load(detailHtml);
          const title =
            detail("h1").first().text().replace(/\s+/g, " ").trim() ||
            resultTitle;
          const alternatives = metadataValue(
            detail,
            /Diğer Adları|Alternative/i
          )
            .split(/[,/]/)
            .map((value) => value.trim())
            .filter(Boolean);
          const score = Math.max(
            titleScore(query, title),
            ...alternatives.map((alias) => titleScore(query, alias))
          );
          return {
            source: "novel-oku-tr" as const,
            sourceId: sourceIdFromUrl(url),
            title,
            url,
            score,
          };
        })
    );

    return candidates
      .filter((candidate) => candidate.score >= 0.35)
      .sort((a, b) => b.score - a.score);
  },

  async getNovel(candidate: NovelCandidate): Promise<SourceNovel> {
    const chapterListUrl = new URL("ajax/chapters/?t=1", candidate.url);
    const [html, chapterHtml] = await Promise.all([
      fetchSourceText(candidate.url),
      fetchSourceText(chapterListUrl.toString(), { method: "POST" }),
    ]);
    const $ = cheerio.load(html);
    const chapterPage = cheerio.load(chapterHtml);
    const title =
      $("h1").first().text().replace(/\s+/g, " ").trim() || candidate.title;
    const author = metadataValue($, /Yazar|Author/i) || "Bilinmeyen yazar";
    const rawStatus = metadataValue($, /Durumu|Status/i);
    const status = /completed|tamamlandı/i.test(rawStatus)
      ? "completed"
      : /ongoing|devam/i.test(rawStatus)
        ? "ongoing"
        : "unknown";
    const chapterByNumber = new Map<number, SourceChapterRef>();

    chapterPage('a[href*="/bolum-"]').each((_, link) => {
      const node = chapterPage(link);
      const url = absoluteUrl(node.attr("href") ?? "");
      const numberMatch = new URL(url).pathname.match(/\/bolum-(\d+)\/?$/i);
      if (!numberMatch) return;
      const number = Number(numberMatch[1]);
      if (chapterByNumber.has(number)) return;
      chapterByNumber.set(number, {
        source: "novel-oku-tr",
        sourceId: `${candidate.sourceId}:${number}`,
        number,
        title:
          node.text().replace(/\s+/g, " ").trim() || `Bölüm ${number}`,
        url,
      });
    });

    const chapters = Array.from(chapterByNumber.values()).sort(
      (a, b) => a.number - b.number
    );
    if (!chapters.length) {
      throw new SourceFetchError(
        "Novel Oku TR bölüm listesi okunamadı.",
        "invalid-content"
      );
    }
    return { ...candidate, title, author, status, chapters };
  },

  async getChapter(reference: SourceChapterRef): Promise<SourceChapter> {
    const html = await fetchSourceText(reference.url);
    const $ = cheerio.load(html);
    const container = $(".reading-content").first();
    if (!container.length) {
      throw new SourceFetchError(
        "Novel Oku TR hikâye alanı bulunamadı.",
        "invalid-content"
      );
    }
    container.find("script, style, iframe, ins, .code-block").remove();
    const contentHtml = sanitizeStoryHtml(container.html() ?? "");
    if (!contentHtml) {
      throw new SourceFetchError(
        "Novel Oku TR bölümü temizlendikten sonra boş kaldı.",
        "invalid-content"
      );
    }
    return {
      source: "novel-oku-tr",
      heading:
        $("#chapter-heading").text().replace(/\s+/g, " ").trim() ||
        reference.title,
      contentHtml,
      sourceUrl: reference.url,
    };
  },
};
