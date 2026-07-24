"use client";

import { useRouter, useSearchParams } from "next/navigation";

type ButtonsProps = {
  chapter: number;
  maxChapter: number;
};

export function Buttons({ chapter, maxChapter }: ButtonsProps) {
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

  const saveAndReload = (nextChapter: number) => {
    if (nextChapter < 1 || nextChapter > maxChapter) return;

    // Var olan tüm query'leri koru; sadece ch'i güncelle
    const sp = new URLSearchParams(searchParams?.toString() ?? "");
    sp.set("ch", String(nextChapter));

    router.replace(`/?${sp.toString()}`);
  };

  const changeChapter = (type: "dec" | "inc") => {
    if (type === "dec") saveAndReload(chapter - 1);
    if (type === "inc") saveAndReload(chapter + 1);
  };

  return (
    <div className="flex items-center justify-between">
      {/* Ortada chapter bilgisi */}
      <div className="text-center font-semibold">
        {chapter}/{maxChapter}
      </div>

      {/* Sağda butonlar */}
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
