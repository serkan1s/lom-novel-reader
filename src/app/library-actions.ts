"use server";

import {
  discoverRuntimeNovel,
  fetchRuntimeChapter,
} from "../lib/library/runtime";
import type {
  CreateNovelResult,
  NovelRecord,
} from "../lib/library/types";

export async function createNovelAction(
  _state: CreateNovelResult,
  formData: FormData
): Promise<CreateNovelResult> {
  const title = String(formData.get("title") ?? "");
  try {
    const { novel, chapters } = await discoverRuntimeNovel(title);
    return {
      status: "success",
      novelId: novel.id,
      novel,
      chapters,
      message:
        "Uyuşma var. Novel ve ilk bölüm bu tarayıcıya kaydedildi.",
    };
  } catch (error) {
    return {
      status: "error",
      message:
        error instanceof Error ? error.message : "Novel oluşturulamadı.",
    };
  }
}

export async function fetchChapterAction(
  novel: NovelRecord,
  order: number
) {
  try {
    if (!Number.isInteger(order) || order < 1 || order > novel.totalChapters) {
      throw new Error("Geçersiz bölüm.");
    }
    return {
      status: "success" as const,
      chapter: await fetchRuntimeChapter(novel, order),
    };
  } catch (error) {
    return {
      status: "error" as const,
      message:
        error instanceof Error
          ? error.message
          : "Kaynaklar şu anda okunamadı.",
    };
  }
}
