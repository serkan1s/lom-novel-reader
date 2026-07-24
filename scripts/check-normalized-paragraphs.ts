import fs from "node:fs";
import path from "node:path";
import { createAlignedParagraphs } from "../src/lib/align-paragraphs";

type ChapterEntry = {
  en?: { contentHtml?: string };
  tr?: { contentHtml?: string };
};

type ChapterData = {
  chapters: Record<string, ChapterEntry>;
};

type Options = {
  from?: number;
  to?: number;
  chapter?: number;
  failOnMismatch: boolean;
  showSafeDifferences: boolean;
};

const readNumberOption = (name: string) => {
  const prefix = `--${name}=`;
  const argument = process.argv.find((value) => value.startsWith(prefix));
  if (!argument) return undefined;

  const value = Number(argument.slice(prefix.length));
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${prefix}<pozitif tam sayı> bekleniyor.`);
  }

  return value;
};

const options: Options = {
  from: readNumberOption("from"),
  to: readNumberOption("to"),
  chapter: readNumberOption("chapter"),
  failOnMismatch: !process.argv.includes("--no-fail"),
  showSafeDifferences: process.argv.includes("--show-safe"),
};

if (options.chapter) {
  options.from = options.chapter;
  options.to = options.chapter;
}

if (options.from && options.to && options.from > options.to) {
  throw new Error("--from değeri --to değerinden büyük olamaz.");
}

const dataPath = path.resolve(process.cwd(), "data/chapters.json");
const data = JSON.parse(fs.readFileSync(dataPath, "utf8")) as ChapterData;

const hasVisibleContent = (html: string) =>
  html
    .replace(/<[^>]*>/g, "")
    .replace(/&(?:nbsp|#160);/gi, " ")
    .trim().length > 0;

const countRawParagraphs = (html: string) =>
  html.match(/<p(?:\s[^>]*)?>/gi)?.length ?? 0;

const chapterNumbers = Object.keys(data.chapters)
  .map(Number)
  .filter(Number.isInteger)
  .filter(
    (chapter) =>
      (!options.from || chapter >= options.from) &&
      (!options.to || chapter <= options.to)
  )
  .sort((a, b) => a - b);

if (!chapterNumbers.length) {
  throw new Error("Seçilen aralıkta bölüm bulunamadı.");
}

type Difference = {
  chapter: number;
  rawEn: number;
  rawTr: number;
  normalizedEn: number;
  normalizedTr: number;
  alignedCount: number;
  unresolvedIndexes: number[];
  reasons: string[];
};

const criticalIssues: Difference[] = [];
const safeDifferences: Difference[] = [];

const startedAt = Date.now();

for (const [index, chapterNumber] of chapterNumbers.entries()) {
  const chapter = data.chapters[String(chapterNumber)];
  const enHtml = chapter.en?.contentHtml ?? "";
  const trHtml = chapter.tr?.contentHtml ?? "";
  const aligned = createAlignedParagraphs(enHtml, trHtml);
  const rawEn = countRawParagraphs(enHtml);
  const rawTr = countRawParagraphs(trHtml);
  const rawDifference = Math.abs(rawEn - rawTr);
  const normalizedEn = aligned.filter((paragraph) =>
    hasVisibleContent(paragraph.enHtml)
  ).length;
  const normalizedTr = aligned.filter((paragraph) =>
    hasVisibleContent(paragraph.trHtml)
  ).length;
  const unresolvedIndexes = aligned
    .map((paragraph, paragraphIndex) => {
      const hasEn = hasVisibleContent(paragraph.enHtml);
      const hasTr = hasVisibleContent(paragraph.trHtml);
      return hasEn === hasTr ? undefined : paragraphIndex + 1;
    })
    .filter((paragraphIndex): paragraphIndex is number =>
      Number.isInteger(paragraphIndex)
    );
  const reasons: string[] = [];

  if (aligned.length < Math.max(rawEn, rawTr)) {
    reasons.push("hizalama slotu ham paragraf sayısından az");
  }
  if (Math.abs(normalizedEn - normalizedTr) > rawDifference) {
    reasons.push("normalize farkı ham farktan büyük");
  }
  if (unresolvedIndexes.length > rawDifference) {
    reasons.push("gerekenden fazla boş eşleşme üretildi");
  }

  const difference: Difference = {
    chapter: chapterNumber,
    rawEn,
    rawTr,
    normalizedEn,
    normalizedTr,
    alignedCount: aligned.length,
    unresolvedIndexes,
    reasons,
  };

  if (reasons.length) {
    criticalIssues.push(difference);
  } else if (normalizedEn !== normalizedTr || unresolvedIndexes.length) {
    safeDifferences.push(difference);
  }

  if ((index + 1) % 100 === 0 || index + 1 === chapterNumbers.length) {
    console.log(
      `[kontrol] ${index + 1}/${chapterNumbers.length} bölüm tamamlandı`
    );
  }
}

const printDifference = (difference: Difference) => {
  console.log(
    [
      `- Bölüm ${difference.chapter}`,
      `ham EN/TR=${difference.rawEn}/${difference.rawTr}`,
      `normalize EN/TR=${difference.normalizedEn}/${difference.normalizedTr}`,
      `slot=${difference.alignedCount}`,
      `boş indeksler=${difference.unresolvedIndexes.join(",") || "-"}`,
      difference.reasons.length
        ? `neden=${difference.reasons.join("; ")}`
        : undefined,
    ]
      .filter(Boolean)
      .join(" | ")
  );
};

console.log("");

if (criticalIssues.length) {
  console.log(`Kritik hizalama sorunu bulunan ${criticalIssues.length} bölüm:`);
  for (const issue of criticalIssues) {
    printDifference(issue);
  }
} else {
  console.log(
    `Tüm ${chapterNumbers.length} bölümde normalize edilmiş paragraf yapısı güvenli.`
  );
}

if (safeDifferences.length) {
  console.log("");
  if (options.showSafeDifferences) {
    console.log(
      `Yerleşimi bozmayan ${safeDifferences.length} güvenli içerik farkı:`
    );
    for (const difference of safeDifferences) {
      printDifference(difference);
    }
  } else {
    console.log(
      `${safeDifferences.length} güvenli içerik farkı gizlendi; listelemek için --show-safe kullanın.`
    );
  }
}

console.log(
  `Süre: ${((Date.now() - startedAt) / 1000).toFixed(1)} saniye`
);

if (criticalIssues.length && options.failOnMismatch) {
  process.exitCode = 1;
}
