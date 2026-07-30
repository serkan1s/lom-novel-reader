import { createHash } from "node:crypto";
import * as cheerio from "cheerio";

const ALLOWED_INLINE_TAGS = new Set(["em", "strong", "b", "i", "br"]);

export function normalizeTitle(value: string) {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase("en")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function titleScore(query: string, candidate: string) {
  const normalizedQuery = normalizeTitle(query);
  const normalizedCandidate = normalizeTitle(candidate);
  if (!normalizedQuery || !normalizedCandidate) return 0;
  if (normalizedQuery === normalizedCandidate) return 1;
  const comparableQuery = normalizedQuery
    .split(" ")
    .filter((token) => token !== "the" && token !== "novel")
    .join(" ");
  const comparableCandidate = normalizedCandidate
    .split(" ")
    .filter((token) => token !== "the" && token !== "novel")
    .join(" ");
  if (comparableQuery && comparableQuery === comparableCandidate) return 0.98;
  if (
    normalizedCandidate.includes(normalizedQuery) ||
    normalizedQuery.includes(normalizedCandidate)
  ) {
    return 0.85;
  }
  const queryTokens = new Set(normalizedQuery.split(" "));
  const candidateTokens = new Set(normalizedCandidate.split(" "));
  const common = Array.from(queryTokens).filter((token) =>
    candidateTokens.has(token)
  ).length;
  const union = new Set([...queryTokens, ...candidateTokens]).size;
  return union ? common / union : 0;
}

function sanitizeInlineHtml(innerHtml: string) {
  const $ = cheerio.load(`<div id="lom-root">${innerHtml}</div>`);
  $("#lom-root script, #lom-root style, #lom-root img, #lom-root iframe").remove();
  $("#lom-root *")
    .toArray()
    .reverse()
    .forEach((element) => {
      const node = $(element);
      const tag = node.prop("tagName")?.toLocaleLowerCase("en") ?? "";
      if (!ALLOWED_INLINE_TAGS.has(tag)) {
        node.replaceWith(node.contents());
        return;
      }
      for (const attribute of Object.keys(node.attr() ?? {})) {
        node.removeAttr(attribute);
      }
    });
  return $("#lom-root").html()?.trim() ?? "";
}

export function sanitizeStoryHtml(rawHtml: string) {
  const $ = cheerio.load(rawHtml || "");
  const paragraphs = $("p")
    .map((_, paragraph) => {
      const text = $(paragraph).text().replace(/\s+/g, " ").trim();
      if (!text) return null;
      const html = sanitizeInlineHtml($(paragraph).html() ?? text);
      return html ? `<p>${html}</p>` : null;
    })
    .get()
    .filter((value): value is string => Boolean(value));
  return paragraphs.join("\n");
}

export function contentHash(contentHtml: string) {
  return createHash("sha256").update(contentHtml).digest("hex");
}

export function htmlTextLength(contentHtml: string) {
  const $ = cheerio.load(contentHtml || "");
  return Array.from($.root().text().replace(/\s+/g, " ").trim()).length;
}

export function htmlParagraphCount(contentHtml: string) {
  const $ = cheerio.load(contentHtml || "");
  return $("p").filter((_, element) => Boolean($(element).text().trim())).length;
}
