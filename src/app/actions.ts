import { getSeedChapter, type SeedEntry } from "../lib/seed-data";

export type Fetched = SeedEntry;

const EN_SOURCE_BASE =
  "https://novelight.net/book/lord-of-the-mysteries/chapter-";
const TR_SOURCE_BASE =
  "https://novelokutr.net/novel/lord-of-the-mysteries/cilt-1/bolum-";
const EN_HINT =
  "Seed verisi bulunamadı. `data/chapters.json` dosyasını güncelleyip yeniden deploy edin.";
const TR_HINT =
  "Seed verisi bulunamadı. `data/chapters.json` dosyasına ilgili bölümü ekleyin.";

function hasContent(entry: SeedEntry | undefined | null) {
  return Boolean(entry?.contentHtml && entry.contentHtml.trim().length);
}

function buildFallback(
  chapter: number,
  locale: "en" | "tr",
  baseUrl: string,
  hint: string,
  seed?: SeedEntry | null
): Fetched {
  const heading =
    seed?.heading || (locale === "en" ? `Chapter ${chapter}` : `Bölüm ${chapter}`);

  return {
    heading,
    contentHtml: seed?.contentHtml ?? "",
    sourceUrl: seed?.sourceUrl || `${baseUrl}${chapter}`,
    errorMessage: seed?.errorMessage
      ? `${seed.errorMessage} · ${hint}`
      : hint,
  };
}

export async function fetchEN(chapter: number): Promise<Fetched> {
  const seed = await getSeedChapter(chapter);
  const entry = seed?.en;
  if (hasContent(entry)) {
    return entry!;
  }

  return buildFallback(chapter, "en", EN_SOURCE_BASE, EN_HINT, entry ?? undefined);
}

export async function fetchTR(chapter: number): Promise<Fetched> {
  const seed = await getSeedChapter(chapter);
  const entry = seed?.tr;
  if (hasContent(entry)) {
    return entry!;
  }

  return buildFallback(chapter, "tr", TR_SOURCE_BASE, TR_HINT, entry ?? undefined);
}
