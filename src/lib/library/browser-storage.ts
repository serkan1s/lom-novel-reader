"use client";

import {
  canonicalChapterId,
  chapterOrderFromId,
  createCatalogNovel,
  getNovelChapter,
  VERIFIED_NOVEL_CATALOG,
} from "./catalog";
import type {
  ChapterRecord,
  NovelProgress,
  NovelRecord,
} from "./types";

const LIBRARY_KEY = "lom-browser-library-v1";
const DATABASE_NAME = "lom-browser-cache";
const CHAPTER_STORE = "chapters";
const REMOVED_NOVEL_ID = "lord-of-mysteries";
const REMOVED_NOVEL_CLEANUP_KEY = "lom-removed-lord-of-mysteries-v1";
export const LIBRARY_CHANGED_EVENT = "lom-library-changed";

export type BrowserLibrary = {
  version: 1;
  novels: NovelRecord[];
  progress: Record<string, NovelProgress>;
  hiddenNovelIds: string[];
};

function emptyLibrary(): BrowserLibrary {
  return { version: 1, novels: [], progress: {}, hiddenNovelIds: [] };
}

function writeLibrary(library: BrowserLibrary) {
  window.localStorage.setItem(LIBRARY_KEY, JSON.stringify(library));
  window.dispatchEvent(new Event(LIBRARY_CHANGED_EVENT));
}

export function loadBrowserLibrary() {
  let library = emptyLibrary();
  let changed = false;
  try {
    const raw = window.localStorage.getItem(LIBRARY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as BrowserLibrary & {
        hiddenNovelIds?: string[];
      };
      if (
        parsed.version === 1 &&
        Array.isArray(parsed.novels) &&
        parsed.progress
      ) {
        library = {
          ...parsed,
          hiddenNovelIds: Array.isArray(parsed.hiddenNovelIds)
            ? parsed.hiddenNovelIds
            : [],
        };
        changed = !Array.isArray(parsed.hiddenNovelIds);
      }
    }
  } catch {
    library = emptyLibrary();
  }

  const novelsWithoutRemoved = library.novels.filter(
    (novel) => novel.id !== REMOVED_NOVEL_ID
  );
  const progress = Object.fromEntries(
    Object.entries(library.progress).filter(
      ([novelId]) => novelId !== REMOVED_NOVEL_ID
    )
  );
  const hiddenNovelIds = library.hiddenNovelIds.filter(
    (novelId) => novelId !== REMOVED_NOVEL_ID
  );
  if (
    novelsWithoutRemoved.length !== library.novels.length ||
    Object.keys(progress).length !== Object.keys(library.progress).length ||
    hiddenNovelIds.length !== library.hiddenNovelIds.length
  ) {
    changed = true;
  }

  const novels = novelsWithoutRemoved.map((novel) => {
    const catalogItem = VERIFIED_NOVEL_CATALOG.find(
      (candidate) => candidate.id === novel.id
    );
    if (!catalogItem) return novel;

    const catalogNovel = createCatalogNovel(catalogItem);
    if (
      novel.catalogVersion === 3 &&
      novel.catalogSignature === catalogNovel.catalogSignature
    ) {
      return novel;
    }
    const sourceChanged =
      novel.sourceRoots.en !== catalogNovel.sourceRoots.en ||
      novel.sourceRoots.tr !== catalogNovel.sourceRoots.tr;
    if (sourceChanged) {
      void deleteCachedChapters(novel.id).catch(() => {
        // The catalog update still applies if browser cache cleanup is unavailable.
      });
    }

    const currentProgress = progress[novel.id];
    if (currentProgress) {
      const lastReadOrder = chapterOrderFromId(
        novel,
        currentProgress.lastReadCanonicalChapterId
      );
      progress[novel.id] = {
        ...currentProgress,
        lastReadCanonicalChapterId:
          lastReadOrder
            ? canonicalChapterId(catalogNovel.id, lastReadOrder)
            : canonicalChapterId(catalogNovel.id, 1),
        readCanonicalChapterIds: Array.from(
          new Set(
            currentProgress.readCanonicalChapterIds
              .map((chapterId) => chapterOrderFromId(novel, chapterId))
              .filter((order): order is number => Boolean(order))
              .map((order) => canonicalChapterId(catalogNovel.id, order))
          )
        ),
      };
    }
    changed = true;
    return catalogNovel;
  });
  library = { ...library, novels, progress, hiddenNovelIds };

  if (changed) writeLibrary(library);
  if (!window.localStorage.getItem(REMOVED_NOVEL_CLEANUP_KEY)) {
    window.localStorage.setItem(REMOVED_NOVEL_CLEANUP_KEY, "1");
    void deleteCachedChapters(REMOVED_NOVEL_ID);
  }
  return library;
}

function defaultProgress(novel: NovelRecord): NovelProgress {
  return {
    novelId: novel.id,
    lastReadCanonicalChapterId:
      getNovelChapter(novel, 1)?.id ?? canonicalChapterId(novel.id, 1),
    lastReadAt: new Date(0).toISOString(),
    readCanonicalChapterIds: [],
  };
}

export function progressForNovel(
  library: BrowserLibrary,
  novel: NovelRecord
) {
  return library.progress[novel.id] ?? defaultProgress(novel);
}

export function saveBrowserNovel(novel: NovelRecord) {
  const library = loadBrowserLibrary();
  const existingIndex = library.novels.findIndex(
    (candidate) => candidate.id === novel.id
  );
  const novels = [...library.novels];
  if (existingIndex >= 0) novels[existingIndex] = novel;
  else novels.push(novel);

  writeLibrary({
    ...library,
    novels,
    hiddenNovelIds: library.hiddenNovelIds.filter((id) => id !== novel.id),
    progress: {
      ...library.progress,
      [novel.id]: library.progress[novel.id] ?? defaultProgress(novel),
    },
  });
}

export function recordBrowserVisit(novel: NovelRecord, order: number) {
  const canonical = getNovelChapter(novel, order);
  if (!canonical) return;

  const library = loadBrowserLibrary();
  const current = progressForNovel(library, novel);
  const visitedAt = new Date().toISOString();
  writeLibrary({
    ...library,
    progress: {
      ...library.progress,
      [novel.id]: {
        ...current,
        lastReadCanonicalChapterId: canonical.id,
        lastReadAt: visitedAt,
        readCanonicalChapterIds: Array.from(
          new Set([...current.readCanonicalChapterIds, canonical.id])
        ),
      },
    },
  });
}

export async function removeBrowserNovel(novelId: string) {
  const library = loadBrowserLibrary();
  writeLibrary({
    ...library,
    novels: library.novels.filter((novel) => novel.id !== novelId),
    progress: Object.fromEntries(
      Object.entries(library.progress).filter(([id]) => id !== novelId)
    ),
    hiddenNovelIds: Array.from(
      new Set([...library.hiddenNovelIds, novelId])
    ),
  });

  try {
    await deleteCachedChapters(novelId);
  } catch {
    // The novel is already removed from localStorage. Cache cleanup is best effort.
  }
}

function chapterKey(novelId: string, canonicalChapterId: string) {
  return `${novelId}:${canonicalChapterId}`;
}

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(CHAPTER_STORE)) {
        request.result.createObjectStore(CHAPTER_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function deleteCachedChapters(novelId: string) {
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(CHAPTER_STORE, "readwrite");
      const store = transaction.objectStore(CHAPTER_STORE);
      const request = store.openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        if (
          typeof cursor.key === "string" &&
          cursor.key.startsWith(`${novelId}:`)
        ) {
          cursor.delete();
        }
        cursor.continue();
      };
      request.onerror = () => reject(request.error);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export async function getBrowserChapter(
  novelId: string,
  canonicalChapterId: string
) {
  const database = await openDatabase();
  try {
    return await new Promise<ChapterRecord | null>((resolve, reject) => {
      const transaction = database.transaction(CHAPTER_STORE, "readonly");
      const request = transaction
        .objectStore(CHAPTER_STORE)
        .get(chapterKey(novelId, canonicalChapterId));
      request.onsuccess = () =>
        resolve((request.result as ChapterRecord | undefined) ?? null);
      request.onerror = () => reject(request.error);
    });
  } finally {
    database.close();
  }
}

export async function saveBrowserChapter(chapter: ChapterRecord) {
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(CHAPTER_STORE, "readwrite");
      transaction
        .objectStore(CHAPTER_STORE)
        .put(
          chapter,
          chapterKey(chapter.novelId, chapter.canonicalChapterId)
        );
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}
