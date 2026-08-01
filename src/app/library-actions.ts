"use server";

import { fetchRuntimeChapter } from "../lib/library/runtime";
import type { NovelRecord } from "../lib/library/types";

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
