import { createHash } from "node:crypto";
import type {
  CanonicalChapter,
  NovelCandidate,
  NovelRecord,
  SourceChapterRef,
  SourceKey,
} from "../library/types";
import { normalizeTitle } from "./clean";
import { novelTurkAdapter } from "./novel-turk";
import { royalRoadAdapter } from "./royal-road";
import type { NovelSourceAdapter, SourceChapter } from "./types";

const adapters: Record<SourceKey, NovelSourceAdapter | undefined> = {
  "royal-road": royalRoadAdapter,
  "novel-turk": novelTurkAdapter,
  "legacy-seed": undefined,
};

export function slugifyTitle(title: string) {
  return normalizeTitle(title)
    .replace(/\s+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function stableChapterId(novelId: string, reference: SourceChapterRef) {
  const suffix = createHash("sha256")
    .update(`${reference.source}:${reference.sourceId}:${reference.url}`)
    .digest("hex")
    .slice(0, 12);
  return `${novelId}-${suffix}`;
}

function selectCandidate(
  language: "İngilizce" | "Türkçe",
  candidates: NovelCandidate[]
) {
  const [best, second] = candidates;
  if (!best || best.score < 0.85) {
    throw new Error(`${language} kaynakta güçlü bir sonuç bulunamadı.`);
  }
  if (second && best.score - second.score < 0.1) {
    throw new Error(
      `${language} kaynakta birden fazla yakın sonuç bulundu: ${best.title}, ${second.title}.`
    );
  }
  return best;
}

export async function discoverNovel(query: string): Promise<NovelRecord> {
  const trimmed = query.normalize("NFKC").trim();
  if (trimmed.length < 2 || trimmed.length > 120) {
    throw new Error("Novel adı 2 ile 120 karakter arasında olmalı.");
  }
  const [enCandidates, trCandidates] = await Promise.all([
    royalRoadAdapter.searchNovel(trimmed),
    novelTurkAdapter.searchNovel(trimmed),
  ]);
  const enCandidate = selectCandidate("İngilizce", enCandidates);
  const trCandidate = selectCandidate("Türkçe", trCandidates);
  const [enNovel, trNovel] = await Promise.all([
    royalRoadAdapter.getNovel(enCandidate),
    novelTurkAdapter.getNovel(trCandidate),
  ]);

  const id = slugifyTitle(enNovel.title || trimmed);
  const trByNumber = new Map(
    trNovel.chapters.map((chapter) => [chapter.number, chapter])
  );
  const canonicalChapters: CanonicalChapter[] = enNovel.chapters.map(
    (enReference, index) => ({
      id: stableChapterId(id, enReference),
      order: index + 1,
      title: enReference.title,
      enRefs: [enReference],
      trRefs: trByNumber.has(enReference.number)
        ? [trByNumber.get(enReference.number)!]
        : [],
    })
  );

  const now = new Date().toISOString();
  return {
    id,
    slug: id,
    title: enNovel.title,
    titleEn: enNovel.title,
    titleTr: trNovel.title,
    author:
      enNovel.author !== "Bilinmeyen yazar" ? enNovel.author : trNovel.author,
    totalChapters: canonicalChapters.length,
    status:
      enNovel.status === "completed" && trNovel.status === "completed"
        ? "completed"
        : enNovel.status === "ongoing" || trNovel.status === "ongoing"
          ? "ongoing"
          : "unknown",
    sourceRoots: { en: enNovel.url, tr: trNovel.url },
    sourceNovelIds: { en: enNovel.sourceId, tr: trNovel.sourceId },
    canonicalChapters,
    createdAt: now,
    updatedAt: now,
  };
}

export async function fetchChapterReference(
  reference: SourceChapterRef
): Promise<SourceChapter> {
  const adapter = adapters[reference.source];
  if (!adapter) {
    throw new Error(`Kaynak adaptörü bulunamadı: ${reference.source}`);
  }
  return adapter.getChapter(reference);
}
