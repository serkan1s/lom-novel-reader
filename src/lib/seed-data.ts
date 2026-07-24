import { readFile } from "fs/promises";
import path from "path";

export type SeedEntry = {
  heading: string;
  contentHtml: string;
  sourceUrl?: string;
  errorMessage?: string;
};

type SeedFile = {
  chapters?: Record<
    string,
    {
      en: SeedEntry;
      tr: SeedEntry;
    }
  >;
};

let cache: Record<string, { en: SeedEntry; tr: SeedEntry }> | null = null;

function resolveSeedPath() {
  return path.join(process.cwd(), "data", "chapters.json");
}

async function loadSeedFile() {
  if (cache) return cache;
  try {
    const raw = await readFile(resolveSeedPath(), "utf8");
    const parsed: SeedFile = JSON.parse(raw);
    cache = parsed.chapters ?? {};
  } catch (error) {
    console.warn("[seed-data] Seed dosyası okunamadı", error);
    cache = null;
  }
  return cache;
}

export async function getSeedChapter(chapter: number) {
  const chapters = await loadSeedFile();
  if (!chapters) return null;
  return chapters[String(chapter)] ?? null;
}
