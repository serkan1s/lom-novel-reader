"use client";

import { useRouter, useSearchParams } from "next/navigation";

type ButtonsProps = {
  novelId: string;
  chapter: number;
  maxChapter: number;
};

export function Buttons({ novelId, chapter, maxChapter }: ButtonsProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const lang = (searchParams?.get("lang") as "tr" | "en") ?? "en";

  const labels =
    lang === "tr"
      ? {
          prev: "← Önceki",
          next: "Sonraki →",
          prevTitle: "Önceki Bölüm",
          nextTitle: "Sonraki Bölüm",
        }
      : {
          prev: "← Prev",
          next: "Next →",
          prevTitle: "Previous Chapter",
          nextTitle: "Next Chapter",
        };

  const openChapter = (nextChapter: number) => {
    if (nextChapter < 1 || nextChapter > maxChapter) return;

    const sp = new URLSearchParams(searchParams?.toString() ?? "");
    sp.delete("ch");
    const query = sp.size ? `?${sp.toString()}` : "";
    router.push(
      `/novels/${encodeURIComponent(novelId)}/chapters/${nextChapter}${query}`
    );
  };

  const changeChapter = (type: "dec" | "inc") => {
    if (type === "dec") openChapter(chapter - 1);
    if (type === "inc") openChapter(chapter + 1);
  };

  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => router.push("/")}
          className="rounded-md border border-white/15 px-3 py-2 text-sm text-white/65 transition hover:bg-white/10 hover:text-white"
        >
          ← Kütüphane
        </button>
        <div className="text-center font-semibold">
          {chapter}/{maxChapter}
        </div>
      </div>

      <div className="flex gap-2">
        <button
          onClick={() => changeChapter("dec")}
          disabled={chapter <= 1}
          className="px-4 py-2 rounded-md bg-white/10 hover:bg-white/20 border border-white/15 transition disabled:opacity-40 disabled:cursor-not-allowed"
          title={labels.prevTitle}
          type="button"
        >
          {labels.prev}
        </button>

        <button
          onClick={() => changeChapter("inc")}
          disabled={chapter >= maxChapter}
          className="px-4 py-2 rounded-md bg-[#f32d2d] hover:brightness-110 text-black font-semibold shadow transition disabled:opacity-50 disabled:cursor-not-allowed"
          title={labels.nextTitle}
          type="button"
        >
          {labels.next}
        </button>
      </div>
    </div>
  );
}
