import type {
  NovelCandidate,
  SourceChapterRef,
  SourceKey,
} from "../library/types";

export type SourceNovel = NovelCandidate & {
  author: string;
  status: "completed" | "ongoing" | "unknown";
  chapters: SourceChapterRef[];
};

export type SourceChapter = {
  source: SourceKey;
  heading: string;
  contentHtml: string;
  sourceUrl: string;
};

export interface NovelSourceAdapter {
  readonly key: SourceKey;
  searchNovel(query: string): Promise<NovelCandidate[]>;
  getNovel(candidate: NovelCandidate): Promise<SourceNovel>;
  getChapter(reference: SourceChapterRef): Promise<SourceChapter>;
}
