"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logout, requireSession } from "../lib/auth";
import {
  createNovel,
  prepareNextChapters,
} from "../lib/library/service";
import type { CreateNovelResult } from "../lib/library/types";

export async function createNovelAction(
  _state: CreateNovelResult,
  formData: FormData
): Promise<CreateNovelResult> {
  await requireSession();
  const title = String(formData.get("title") ?? "");
  try {
    const novel = await createNovel(title);
    after(() => prepareNextChapters(novel.id, 1));
    revalidatePath("/");
    return {
      status: "success",
      novelId: novel.id,
      message: "Uyuşma var. Novel oluşturuldu ve sonraki bölümler hazırlanıyor.",
    };
  } catch (error) {
    return {
      status: "error",
      message:
        error instanceof Error ? error.message : "Novel oluşturulamadı.",
    };
  }
}

export async function logoutAction() {
  await logout();
  redirect("/login");
}
