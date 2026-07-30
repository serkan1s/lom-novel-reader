import type { AlignedParagraph } from "../align-paragraphs";

export type Locale = "en" | "tr";
export type ChapterStatus = "ready" | "warning";
export type PreparationStatus =
  | "pending"
  | "preparing"
  | "ready"
  | "warning"
  | "failed"
  | "blocked";

export type SourceKey =
  | "royal-road"
  | "novel-bin"
  | "novel-roll"
  | "novel-turk"
  | "novel-oku-tr"
  | "novel-gecesi"
  | "legacy-seed";

export type NovelCandidate = {
  source: SourceKey;
  sourceId: string;
  title: string;
  url: string;
  score: number;
};

export type SourceChapterRef = {
  source: SourceKey;
  sourceId: string;
  number: number;
  title: string;
  url: string;
};

export type CanonicalChapter = {
  id: string;
  order: number;
  title: string;
  enRefs: SourceChapterRef[];
  trRefs: SourceChapterRef[];
};

export type NovelRecord = {
  id: string;
  slug: string;
  title: string;
  titleEn: string;
  titleTr: string;
  author: string;
  totalChapters: number;
  status: "completed" | "ongoing" | "unknown";
  sourceRoots: Partial<Record<Locale, string>>;
  sourceNovelIds: Partial<Record<Locale, string>>;
  canonicalChapters: CanonicalChapter[];
  catalogVersion?: 1;
  legacySeed?: boolean;
  createdAt: string;
  updatedAt: string;
};

export type NovelProgress = {
  novelId: string;
  lastReadCanonicalChapterId: string;
  lastReadAt: string;
  readCanonicalChapterIds: string[];
};

export type ChapterLanguage = {
  heading: string;
  contentHtml: string;
  sourceUrls: string[];
  sourceHash: string;
  errorMessage?: string;
};

export type ChapterRecord = {
  novelId: string;
  canonicalChapterId: string;
  order: number;
  status: ChapterStatus;
  warningReasons: string[];
  en: ChapterLanguage;
  tr: ChapterLanguage;
  alignedParagraphs: AlignedParagraph[];
  validatorVersion: "alignment-v4";
  preparedAt: string;
};

export type PreparationRecord = {
  novelId: string;
  canonicalChapterId: string;
  status: PreparationStatus;
  attemptCount: number;
  leaseId?: string;
  leaseUntil?: string;
  nextRetryAt?: string;
  lastError?: string;
  updatedAt: string;
};

export type LibraryIndex = {
  novelIds: string[];
  updatedAt: string;
};

export type NovelCard = {
  novel: NovelRecord;
  progress: NovelProgress;
  currentOrder: number;
};

export type CreateNovelResult =
  | { status: "idle" }
  | { status: "error"; message: string }
  | {
      status: "success";
      novelId: string;
      message: string;
      novel: NovelRecord;
      chapters: ChapterRecord[];
    };
