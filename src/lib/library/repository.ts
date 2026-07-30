import type {
  ChapterRecord,
  LibraryIndex,
  NovelProgress,
  NovelRecord,
  PreparationRecord,
} from "./types";
import { readJson, updateJson, writeJson } from "./storage";

const indexKey = "library/index.json";
const novelKey = (novelId: string) => `novels/${novelId}/metadata.json`;
const progressKey = (novelId: string) => `novels/${novelId}/progress.json`;
const chapterKey = (novelId: string, canonicalChapterId: string) =>
  `novels/${novelId}/chapters/${canonicalChapterId}.json`;
const preparationKey = (novelId: string, canonicalChapterId: string) =>
  `novels/${novelId}/preparation/${canonicalChapterId}.json`;

function emptyIndex(): LibraryIndex {
  return { novelIds: [], updatedAt: new Date(0).toISOString() };
}

export async function listNovels() {
  const index = (await readJson<LibraryIndex>(indexKey)) ?? emptyIndex();
  const novels = await Promise.all(index.novelIds.map((id) => getNovel(id)));
  return novels.filter((novel): novel is NovelRecord => Boolean(novel));
}

export async function getNovel(novelId: string) {
  return readJson<NovelRecord>(novelKey(novelId));
}

export async function saveNovel(novel: NovelRecord) {
  return writeJson(novelKey(novel.id), novel);
}

export async function publishNovel(novel: NovelRecord) {
  await saveNovel(novel);
  await updateJson<LibraryIndex>(indexKey, emptyIndex, (current) => ({
    novelIds: current.novelIds.includes(novel.id)
      ? current.novelIds
      : [...current.novelIds, novel.id],
    updatedAt: new Date().toISOString(),
  }));
  return novel;
}

export async function getProgress(
  novelId: string,
  firstCanonicalChapterId: string
) {
  return (
    (await readJson<NovelProgress>(progressKey(novelId))) ?? {
      novelId,
      lastReadCanonicalChapterId: firstCanonicalChapterId,
      lastReadAt: new Date(0).toISOString(),
      readCanonicalChapterIds: [],
    }
  );
}

export async function saveProgress(
  novelId: string,
  canonicalChapterId: string,
  visitedAt = new Date().toISOString()
) {
  return updateJson<NovelProgress>(
    progressKey(novelId),
    () => ({
      novelId,
      lastReadCanonicalChapterId: canonicalChapterId,
      lastReadAt: visitedAt,
      readCanonicalChapterIds: [],
    }),
    (current) => ({
      ...current,
      lastReadCanonicalChapterId:
        visitedAt >= current.lastReadAt
          ? canonicalChapterId
          : current.lastReadCanonicalChapterId,
      lastReadAt: visitedAt >= current.lastReadAt ? visitedAt : current.lastReadAt,
      readCanonicalChapterIds: Array.from(
        new Set([...current.readCanonicalChapterIds, canonicalChapterId])
      ),
    })
  );
}

export async function getChapter(
  novelId: string,
  canonicalChapterId: string
) {
  return readJson<ChapterRecord>(chapterKey(novelId, canonicalChapterId));
}

export async function saveChapter(chapter: ChapterRecord) {
  return writeJson(
    chapterKey(chapter.novelId, chapter.canonicalChapterId),
    chapter
  );
}

export async function getPreparation(
  novelId: string,
  canonicalChapterId: string
) {
  return readJson<PreparationRecord>(
    preparationKey(novelId, canonicalChapterId)
  );
}

export async function savePreparation(preparation: PreparationRecord) {
  return writeJson(
    preparationKey(
      preparation.novelId,
      preparation.canonicalChapterId
    ),
    preparation
  );
}
