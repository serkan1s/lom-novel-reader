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

export function validateBilingualChapter(enHtml: string, trHtml: string) {
  const warningReasons: string[] = [];
  const enParagraphs = htmlParagraphCount(enHtml);
  const trParagraphs = htmlParagraphCount(trHtml);
  const enLength = htmlTextLength(enHtml);
  const trLength = htmlTextLength(trHtml);

  if (!enLength) warningReasons.push("İngilizce içerik bulunamadı.");
  if (!trLength) warningReasons.push("Türkçe içerik bulunamadı.");
  if (enLength && enParagraphs < 3) {
    warningReasons.push("İngilizce hikâye bloğu sayısı beklenenden az.");
  }
  if (trLength && trParagraphs < 3) {
    warningReasons.push("Türkçe hikâye bloğu sayısı beklenenden az.");
  }
  if (enLength && trLength && enParagraphs !== trParagraphs) {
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
