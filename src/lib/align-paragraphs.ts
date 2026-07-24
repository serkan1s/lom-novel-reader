import * as cheerio from "cheerio";

export type AlignedParagraph = {
  enHtml: string;
  trHtml: string;
};

type Locale = "en" | "tr";

type Paragraph = {
  html: string;
  text: string;
  length: number;
  sentenceCount: number;
  stableTokens: Set<string>;
};

type AlignmentStep = {
  enStart: number;
  trStart: number;
  enCount: number;
  trCount: number;
};

type AlignmentScore = {
  structuralChanges: number;
  contentCost: number;
};

const ALIGNMENT_MOVES = [
  [1, 1],
  [2, 1],
  [1, 2],
  [3, 1],
  [1, 3],
  [3, 2],
  [2, 3],
] as const;

const sentenceSegmenters = {
  en: new Intl.Segmenter("en", { granularity: "sentence" }),
  tr: new Intl.Segmenter("tr", { granularity: "sentence" }),
};

const normalizeText = (text: string) => text.replace(/\s+/g, " ").trim();

const escapeHtml = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

const splitSentences = (text: string, locale: Locale) =>
  Array.from(sentenceSegmenters[locale].segment(text))
    .map(({ segment }) => normalizeText(segment))
    .filter(Boolean);

const getStableTokens = (text: string) => {
  const tokens: string[] = Array.from(
    text.matchAll(/[\p{L}\p{N}]+/gu),
    ([token]) => token
  );

  return new Set(
    tokens
      .filter(
        (token) =>
          /\d/u.test(token) ||
          (token.length >= 4 && /^\p{Lu}/u.test(token))
      )
      .map((token) => token.toLocaleLowerCase("en"))
  );
};

const readParagraphs = (html: string, locale: Locale): Paragraph[] => {
  const $ = cheerio.load(html || "");
  const paragraphs = $("p")
    .map((_, element) => {
      const text = normalizeText($(element).text());

      return {
        html: $(element).html() ?? escapeHtml(text),
        text,
        length: Array.from(text).length,
        sentenceCount: splitSentences(text, locale).length,
        stableTokens: getStableTokens(text),
      };
    })
    .get();

  if (paragraphs.length || !normalizeText($.root().text())) {
    return paragraphs;
  }

  const text = normalizeText($.root().text());
  return [
    {
      html,
      text,
      length: Array.from(text).length,
      sentenceCount: splitSentences(text, locale).length,
      stableTokens: getStableTokens(text),
    },
  ];
};

const sum = (values: number[]) =>
  values.reduce((total, value) => total + value, 0);

const alignmentCost = (
  enGroup: Paragraph[],
  trGroup: Paragraph[],
  trToEnLengthRatio: number
) => {
  const enLength = sum(enGroup.map((paragraph) => paragraph.length));
  const trLength = sum(trGroup.map((paragraph) => paragraph.length));
  const enSentences = sum(
    enGroup.map((paragraph) => paragraph.sentenceCount)
  );
  const trSentences = sum(
    trGroup.map((paragraph) => paragraph.sentenceCount)
  );

  const expectedTrLength = enLength * trToEnLengthRatio;
  const lengthCost =
    Math.abs(Math.log((trLength + 12) / (expectedTrLength + 12))) * 1.7;
  const sentenceCost =
    (Math.abs(enSentences - trSentences) /
      Math.max(1, enSentences, trSentences)) *
    1.35;
  const groupingCost =
    (enGroup.length + trGroup.length - 2) * 0.55;

  const enTokens = new Set(
    enGroup.flatMap((paragraph) => Array.from(paragraph.stableTokens))
  );
  const trTokens = new Set(
    trGroup.flatMap((paragraph) => Array.from(paragraph.stableTokens))
  );
  const commonTokenCount = Array.from(enTokens).filter((token) =>
    trTokens.has(token)
  ).length;
  const stableTokenReward = Math.min(0.45, commonTokenCount * 0.15);

  return lengthCost + sentenceCost + groupingCost - stableTokenReward;
};

const isBetterScore = (
  candidate: AlignmentScore,
  current: AlignmentScore | undefined
) => {
  if (!current) return true;

  if (candidate.structuralChanges !== current.structuralChanges) {
    return candidate.structuralChanges < current.structuralChanges;
  }

  return candidate.contentCost < current.contentCost;
};

const alignParagraphs = (
  enParagraphs: Paragraph[],
  trParagraphs: Paragraph[]
): AlignmentStep[] => {
  if (enParagraphs.length === trParagraphs.length) {
    return enParagraphs.map((_, index) => ({
      enStart: index,
      trStart: index,
      enCount: 1,
      trCount: 1,
    }));
  }

  const enCount = enParagraphs.length;
  const trCount = trParagraphs.length;
  const trToEnLengthRatio =
    (sum(trParagraphs.map((paragraph) => paragraph.length)) + 1) /
    (sum(enParagraphs.map((paragraph) => paragraph.length)) + 1);
  const scores: Array<Array<AlignmentScore | undefined>> = Array.from(
    { length: enCount + 1 },
    () => Array(trCount + 1).fill(undefined)
  );
  const previous: Array<
    Array<
      | {
          enIndex: number;
          trIndex: number;
          enStep: number;
          trStep: number;
        }
      | undefined
    >
  > = Array.from({ length: enCount + 1 }, () =>
    Array(trCount + 1).fill(undefined)
  );

  scores[0][0] = {
    structuralChanges: 0,
    contentCost: 0,
  };

  for (let enIndex = 0; enIndex <= enCount; enIndex += 1) {
    for (let trIndex = 0; trIndex <= trCount; trIndex += 1) {
      const currentScore = scores[enIndex][trIndex];
      if (!currentScore) continue;

      for (const [enStep, trStep] of ALIGNMENT_MOVES) {
        if (
          enIndex + enStep > enCount ||
          trIndex + trStep > trCount
        ) {
          continue;
        }

        const nextScore: AlignmentScore = {
          // Önce mümkün olan en az bölme/birleştirme işlemini seç.
          // Örneğin sayı farkı 1 ise yalnızca tek bir 2↔1 adıma izin verir.
          structuralChanges:
            currentScore.structuralChanges + enStep + trStep - 2,
          contentCost:
            currentScore.contentCost +
            alignmentCost(
              enParagraphs.slice(enIndex, enIndex + enStep),
              trParagraphs.slice(trIndex, trIndex + trStep),
              trToEnLengthRatio
            ),
        };
        const currentNextScore =
          scores[enIndex + enStep][trIndex + trStep];

        if (isBetterScore(nextScore, currentNextScore)) {
          scores[enIndex + enStep][trIndex + trStep] = nextScore;
          previous[enIndex + enStep][trIndex + trStep] = {
            enIndex,
            trIndex,
            enStep,
            trStep,
          };
        }
      }
    }
  }

  const alignment: AlignmentStep[] = [];
  let enIndex = enCount;
  let trIndex = trCount;

  while (enIndex > 0 || trIndex > 0) {
    const step = previous[enIndex][trIndex];

    if (!step) {
      const fallbackLength = Math.max(enCount, trCount);
      return Array.from({ length: fallbackLength }, (_, index) => ({
        enStart: Math.min(index, Math.max(0, enCount - 1)),
        trStart: Math.min(index, Math.max(0, trCount - 1)),
        enCount: index < enCount ? 1 : 0,
        trCount: index < trCount ? 1 : 0,
      }));
    }

    alignment.push({
      enStart: step.enIndex,
      trStart: step.trIndex,
      enCount: step.enStep,
      trCount: step.trStep,
    });
    enIndex = step.enIndex;
    trIndex = step.trIndex;
  }

  return alignment.reverse();
};

const partitionSentences = (
  sentences: string[],
  targetLengths: number[]
) => {
  if (targetLengths.length === 1) {
    return [sentences.join(" ")];
  }

  const sentenceLengths = sentences.map(
    (sentence) => Array.from(sentence).length
  );
  const totalSentenceLength = sum(sentenceLengths);
  const totalTargetLength = Math.max(1, sum(targetLengths));
  const cumulativeSentenceLengths = [0];

  for (const length of sentenceLengths) {
    cumulativeSentenceLengths.push(
      cumulativeSentenceLengths[cumulativeSentenceLengths.length - 1] +
        length
    );
  }

  const parts: string[] = [];
  let sentenceStart = 0;
  let cumulativeTargetLength = 0;

  for (let partIndex = 0; partIndex < targetLengths.length - 1; partIndex += 1) {
    cumulativeTargetLength += targetLengths[partIndex];
    const desiredLength =
      (cumulativeTargetLength / totalTargetLength) * totalSentenceLength;
    const remainingPartCount = targetLengths.length - partIndex - 1;
    const minEnd = sentenceStart + 1;
    const maxEnd = sentences.length - remainingPartCount;
    let bestEnd = minEnd;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (let sentenceEnd = minEnd; sentenceEnd <= maxEnd; sentenceEnd += 1) {
      const distance = Math.abs(
        cumulativeSentenceLengths[sentenceEnd] - desiredLength
      );
      if (distance < bestDistance) {
        bestDistance = distance;
        bestEnd = sentenceEnd;
      }
    }

    parts.push(sentences.slice(sentenceStart, bestEnd).join(" "));
    sentenceStart = bestEnd;
  }

  parts.push(sentences.slice(sentenceStart).join(" "));
  return parts;
};

const expandParagraphGroup = (
  paragraphs: Paragraph[],
  targetCount: number,
  locale: Locale,
  targetLengths: number[]
) => {
  if (paragraphs.length === targetCount) {
    return paragraphs.map((paragraph) => paragraph.html);
  }

  const sentences = paragraphs.flatMap((paragraph) =>
    splitSentences(paragraph.text, locale)
  );

  if (sentences.length >= targetCount) {
    return partitionSentences(sentences, targetLengths).map(escapeHtml);
  }

  const preservedHtml =
    paragraphs.length === 1
      ? paragraphs[0].html
      : escapeHtml(paragraphs.map((paragraph) => paragraph.text).join(" "));

  return [
    preservedHtml,
    ...Array.from({ length: targetCount - 1 }, () => ""),
  ];
};

export const createAlignedParagraphs = (
  enHtml: string,
  trHtml: string
): AlignedParagraph[] => {
  const enParagraphs = readParagraphs(enHtml, "en");
  const trParagraphs = readParagraphs(trHtml, "tr");

  if (!enParagraphs.length || !trParagraphs.length) {
    const length = Math.max(enParagraphs.length, trParagraphs.length);
    return Array.from({ length }, (_, index) => ({
      enHtml: enParagraphs[index]?.html ?? "",
      trHtml: trParagraphs[index]?.html ?? "",
    }));
  }

  return alignParagraphs(enParagraphs, trParagraphs).flatMap((step) => {
    const enGroup = enParagraphs.slice(
      step.enStart,
      step.enStart + step.enCount
    );
    const trGroup = trParagraphs.slice(
      step.trStart,
      step.trStart + step.trCount
    );
    const targetCount = Math.max(enGroup.length, trGroup.length);
    const enParts = expandParagraphGroup(
      enGroup,
      targetCount,
      "en",
      trGroup.map((paragraph) => paragraph.length)
    );
    const trParts = expandParagraphGroup(
      trGroup,
      targetCount,
      "tr",
      enGroup.map((paragraph) => paragraph.length)
    );

    return Array.from({ length: targetCount }, (_, index) => ({
      enHtml: enParts[index] ?? "",
      trHtml: trParts[index] ?? "",
    }));
  });
};
