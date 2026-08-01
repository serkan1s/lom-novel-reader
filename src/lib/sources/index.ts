import { createHash } from "node:crypto";
import type {
  CanonicalChapter,
  NovelCandidate,
  NovelRecord,
  SourceChapterRef,
  SourceKey,
} from "../library/types";
import { normalizeTitle } from "./clean";
import { novelBinAdapter } from "./novel-bin";
import { novelFullAdapter } from "./novel-full";
import { novelGecesiAdapter } from "./novel-gecesi";
import { novelOkuTrAdapter } from "./novel-oku-tr";
import { novelRollAdapter } from "./novel-roll";
import { novelTurkAdapter } from "./novel-turk";
import { royalRoadAdapter } from "./royal-road";
import type {
  NovelSourceAdapter,
  SourceChapter,
  SourceNovel,
} from "./types";

const adapters: Record<SourceKey, NovelSourceAdapter | undefined> = {
  "royal-road": royalRoadAdapter,
  "novel-bin": novelBinAdapter,
  "novel-full": novelFullAdapter,
  "novel-roll": novelRollAdapter,
  "novel-turk": novelTurkAdapter,
  "novel-oku-tr": novelOkuTrAdapter,
  "novel-gecesi": novelGecesiAdapter,
};

const englishAdapters = [
  royalRoadAdapter,
  novelBinAdapter,
  novelFullAdapter,
  novelRollAdapter,
] as const;
const turkishAdapters = [
  novelTurkAdapter,
  novelOkuTrAdapter,
  novelGecesiAdapter,
] as const;

const sourceNames: Record<SourceKey, string> = {
  "royal-road": "Royal Road",
  "novel-bin": "NovelBin",
  "novel-full": "NovelFull",
  "novel-roll": "NovelRoll",
  "novel-turk": "Novel Türk",
  "novel-oku-tr": "Novel Oku TR",
  "novel-gecesi": "Novel Gecesi",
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
  adapter: NovelSourceAdapter,
  candidates: NovelCandidate[]
) {
  const uniqueTitles = candidates.filter(
    (candidate, index) =>
      candidates.findIndex(
        (item) => normalizeTitle(item.title) === normalizeTitle(candidate.title)
      ) === index
  );
  const [best, second] = uniqueTitles;
  if (!best || best.score < 0.85) {
    throw new Error(
      `${sourceNames[adapter.key]} üzerinde güçlü bir sonuç bulunamadı.`
    );
  }
  if (second && best.score - second.score < 0.1) {
    throw new Error(
      `${sourceNames[adapter.key]} üzerinde birden fazla yakın sonuç bulundu: ${best.title}, ${second.title}.`
    );
  }
  return best;
}

async function loadSourceNovel(
  adapter: NovelSourceAdapter,
  query: string
): Promise<SourceNovel | undefined> {
  try {
    const candidates = await adapter.searchNovel(query);
    return await adapter.getNovel(selectCandidate(adapter, candidates));
  } catch {
    return undefined;
  }
}

function orderedNovels(primary: SourceNovel, novels: SourceNovel[]) {
  return [
    primary,
    ...novels.filter((novel) => novel.source !== primary.source),
  ];
}

function refsForNumber(novels: SourceNovel[], number: number) {
  return novels
    .map((novel) =>
      novel.chapters.find((chapter) => chapter.number === number)
    )
    .filter((chapter): chapter is SourceChapterRef => Boolean(chapter));
}

function buildNovelRecord(
  enNovel: SourceNovel,
  trNovel: SourceNovel,
  enNovels: SourceNovel[],
  trNovels: SourceNovel[],
  includeAlternates: boolean
) {
  const id = slugifyTitle(enNovel.title);
  const orderedEnglish = includeAlternates
    ? orderedNovels(enNovel, enNovels)
    : [enNovel];
  const orderedTurkish = includeAlternates
    ? orderedNovels(trNovel, trNovels)
    : [trNovel];
  const canonicalChapters: CanonicalChapter[] = enNovel.chapters.map(
    (enReference, index) => ({
      id: stableChapterId(id, enReference),
      order: index + 1,
      title: enReference.title,
      enRefs: refsForNumber(orderedEnglish, enReference.number),
      trRefs: refsForNumber(orderedTurkish, enReference.number),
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
  } satisfies NovelRecord;
}

export type NovelDiscoveryOption = {
  novel: NovelRecord;
  sampleNovel: NovelRecord;
};

export async function discoverNovelOptions(
  query: string
): Promise<NovelDiscoveryOption[]> {
  const trimmed = query.normalize("NFKC").trim();
  if (trimmed.length < 2 || trimmed.length > 120) {
    throw new Error("Novel adı 2 ile 120 karakter arasında olmalı.");
  }
  const [englishResults, turkishResults] = await Promise.all([
    Promise.all(
      englishAdapters.map((adapter) => loadSourceNovel(adapter, trimmed))
    ),
    Promise.all(
      turkishAdapters.map((adapter) => loadSourceNovel(adapter, trimmed))
    ),
  ]);
  const enNovels = englishResults.filter(
    (novel): novel is SourceNovel => Boolean(novel)
  );
  const trNovels = turkishResults.filter(
    (novel): novel is SourceNovel => Boolean(novel)
  );

  if (!enNovels.length) {
    throw new Error(
      "İngilizce novel Royal Road, NovelBin ve NovelRoll üzerinde bulunamadı."
    );
  }
  if (!trNovels.length) {
    throw new Error(
      "Türkçe novel Novel Türk, Novel Oku TR ve Novel Gecesi üzerinde bulunamadı."
    );
  }

  return enNovels
    .flatMap((enNovel) =>
      trNovels.map((trNovel) => ({
        enNovel,
        trNovel,
        score: enNovel.score + trNovel.score,
      }))
    )
    .sort((a, b) => b.score - a.score)
    .map(({ enNovel, trNovel }) => ({
      novel: buildNovelRecord(enNovel, trNovel, enNovels, trNovels, true),
      sampleNovel: buildNovelRecord(
        enNovel,
        trNovel,
        enNovels,
        trNovels,
        false
      ),
    }));
}

export async function discoverNovel(query: string): Promise<NovelRecord> {
  const [option] = await discoverNovelOptions(query);
  if (!option) throw new Error("Eşleşen kaynak çifti bulunamadı.");
  return option.novel;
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
