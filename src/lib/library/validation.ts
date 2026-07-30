import * as cheerio from "cheerio";
import { createAlignedParagraphs } from "../align-paragraphs";
import {
  htmlParagraphCount,
  htmlTextLength,
} from "../sources/clean";

function visibleText(html: string) {
  const $ = cheerio.load(html || "");
  return $.root().text().trim();
}

function hasMinorParagraphDifference(enParagraphs: number, trParagraphs: number) {
  const largestCount = Math.max(enParagraphs, trParagraphs);
  if (largestCount < 10) return enParagraphs === trParagraphs;
  return Math.abs(enParagraphs - trParagraphs) / largestCount <= 0.1;
}

export function validateBilingualChapter(enHtml: string, trHtml: string) {
  const warningReasons: string[] = [];
  const enParagraphs = htmlParagraphCount(enHtml);
  const trParagraphs = htmlParagraphCount(trHtml);
  const enLength = htmlTextLength(enHtml);
  const trLength = htmlTextLength(trHtml);
  const minorParagraphDifference =
    enLength > 0 &&
    trLength > 0 &&
    hasMinorParagraphDifference(enParagraphs, trParagraphs);

  if (!enLength) warningReasons.push("İngilizce içerik bulunamadı.");
  if (!trLength) warningReasons.push("Türkçe içerik bulunamadı.");
  if (enLength && enParagraphs < 3) {
    warningReasons.push("İngilizce hikâye bloğu sayısı beklenenden az.");
  }
  if (trLength && trParagraphs < 3) {
    warningReasons.push("Türkçe hikâye bloğu sayısı beklenenden az.");
  }
  if (
    enLength &&
    trLength &&
    enParagraphs !== trParagraphs &&
    !minorParagraphDifference
  ) {
    warningReasons.push(
      `Paragraf sayıları birebir eşleşmiyor (${enParagraphs} EN / ${trParagraphs} TR).`
    );
  }

  if (enLength && trLength) {
    const characterRatio = trLength / enLength;
    if (characterRatio < 0.55 || characterRatio > 1.8) {
      warningReasons.push(
        `Metin uzunluğu oranı olağan aralığın dışında (${characterRatio.toFixed(
          2
        )}).`
      );
    }
  }

  const alignedParagraphs = createAlignedParagraphs(enHtml, trHtml);
  if (
    !minorParagraphDifference &&
    alignedParagraphs.some(
      (paragraph) =>
        !visibleText(paragraph.enHtml) || !visibleText(paragraph.trHtml)
    )
  ) {
    warningReasons.push("Bazı hikâye bloklarının diğer dilde karşılığı yok.");
  }

  return {
    status: warningReasons.length ? ("warning" as const) : ("ready" as const),
    warningReasons,
    alignedParagraphs,
    stats: {
      enParagraphs,
      trParagraphs,
      enLength,
      trLength,
    },
  };
}
