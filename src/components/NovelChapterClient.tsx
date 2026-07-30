"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchChapterAction } from "../app/library-actions";
import {
  getBrowserChapter,
  loadBrowserLibrary,
  recordBrowserVisit,
  saveBrowserChapter,
} from "../lib/library/browser-storage";
import type {
  ChapterRecord,
  NovelRecord,
} from "../lib/library/types";
import { Buttons } from "./Buttons";
import Reader from "./Reader";

type Props = {
  novelId: string;
  order: number;
  initialLang: "tr" | "en";
};

type ChapterState =
  | { status: "loading"; novel?: NovelRecord }
  | { status: "missing" }
  | { status: "error"; novel: NovelRecord; message: string }
  | { status: "ready"; novel: NovelRecord; chapter: ChapterRecord };

async function cachedOrFetch(novel: NovelRecord, order: number) {
  const canonical = novel.canonicalChapters.find(
    (chapter) => chapter.order === order
  );
  if (!canonical) throw new Error("Bölüm bulunamadı.");

  const cached = await getBrowserChapter(novel.id, canonical.id);
  if (cached?.validatorVersion === "alignment-v4") return cached;

  const result = await fetchChapterAction(novel, order);
  if (result.status === "error") throw new Error(result.message);
  await saveBrowserChapter(result.chapter);
  return result.chapter;
}

async function prefetchNextChapters(novel: NovelRecord, order: number) {
  const targets = novel.canonicalChapters
    .filter(
      (chapter) => chapter.order > order && chapter.order <= order + 5
    )
    .map((chapter) => chapter.order);

  for (let index = 0; index < targets.length; index += 2) {
    await Promise.allSettled(
      targets
        .slice(index, index + 2)
        .map((targetOrder) => cachedOrFetch(novel, targetOrder))
    );
  }
}

export function NovelChapterClient({ novelId, order, initialLang }: Props) {
  const [state, setState] = useState<ChapterState>({ status: "loading" });

  useEffect(() => {
    let active = true;
    const library = loadBrowserLibrary();
    const novel = library.novels.find((candidate) => candidate.id === novelId);

    if (
      !novel ||
      !Number.isInteger(order) ||
      order < 1 ||
      order > novel.totalChapters
    ) {
      setState({ status: "missing" });
      return;
    }

    setState({ status: "loading", novel });
    recordBrowserVisit(novel, order);

    void cachedOrFetch(novel, order)
      .then((chapter) => {
        if (!active) return;
        setState({ status: "ready", novel, chapter });
        void prefetchNextChapters(novel, order);
      })
      .catch((error) => {
        if (!active) return;
        setState({
          status: "error",
          novel,
          message:
            error instanceof Error
              ? error.message
              : "Kaynaklar şu anda okunamadı.",
        });
      });

    return () => {
      active = false;
    };
  }, [novelId, order]);

  if (state.status === "loading") {
    return (
      <main className="min-h-screen bg-[#262626] px-5 py-8 text-white">
        <div className="mx-auto max-w-3xl">
          <Link className="text-sm text-white/55 hover:text-white" href="/">
            ← Kütüphane
          </Link>
          <p className="mt-10 text-white/55">
            {state.novel
              ? `${state.novel.title} · Bölüm ${order} hazırlanıyor…`
              : "Kütüphane yükleniyor…"}
          </p>
        </div>
      </main>
    );
  }

  if (state.status === "missing") {
    return (
      <main className="grid min-h-screen place-items-center bg-[#262626] px-5 text-white">
        <div className="text-center">
          <h1 className="text-2xl font-semibold">Novel veya bölüm bulunamadı</h1>
          <p className="mt-3 text-white/50">
            Bu novel başka bir tarayıcıda oluşturulmuş olabilir.
          </p>
          <Link
            href="/"
            className="mt-6 inline-block rounded-md bg-white px-4 py-3 font-semibold text-black"
          >
            Kütüphaneye dön
          </Link>
        </div>
      </main>
    );
  }

  if (state.status === "error") {
    const sourceLinks = Object.values(state.novel.sourceRoots).filter(
      (url): url is string => Boolean(url)
    );
    return (
      <main className="min-h-screen bg-[#262626] px-5 py-8 text-white">
        <div className="mx-auto max-w-3xl">
          <Link className="text-sm text-white/55 hover:text-white" href="/">
            ← Kütüphane
          </Link>
          <section
            role="alert"
            className="mt-8 rounded-xl border border-amber-300/30 bg-amber-400/10 p-6"
          >
            <p className="text-xs font-bold tracking-[0.16em] text-amber-200/65">
              BÖLÜM HAZIRLANAMADI
            </p>
            <h1 className="mt-3 text-2xl font-semibold">
              {state.novel.title} · {order}/{state.novel.totalChapters}
            </h1>
            <p className="mt-3 leading-7 text-amber-50/80">{state.message}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              {sourceLinks.map((url, index) => (
                <a
                  key={url}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-md border border-amber-200/25 px-4 py-2 text-sm text-amber-50 hover:bg-amber-100/10"
                >
                  Kaynak {index + 1} ↗
                </a>
              ))}
            </div>
          </section>
        </div>
      </main>
    );
  }

  const { novel, chapter } = state;
  const enSourceUrl = chapter.en.sourceUrls[0] ?? novel.sourceRoots.en;
  const trSourceUrl = chapter.tr.sourceUrls[0] ?? novel.sourceRoots.tr;

  return (
    <div className="min-h-screen bg-[#262626] text-white">
      <div className="container mx-auto px-3.5 py-4">
        <Buttons
          novelId={novel.id}
          chapter={order}
          maxChapter={novel.totalChapters}
        />
      </div>

      {chapter.status === "warning" ? (
        <div className="container mx-auto px-3.5">
          <section
            role="alert"
            className="rounded-lg border border-amber-300/35 bg-amber-400/10 px-5 py-4 text-sm text-amber-50"
          >
            <strong className="block text-base">
              Bu bölüm iki dilde tam uyuşmuyor olabilir
            </strong>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-amber-50/75">
              {chapter.warningReasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap gap-3">
              {enSourceUrl ? (
                <a
                  href={enSourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-4"
                >
                  İngilizce kaynak ↗
                </a>
              ) : null}
              {trSourceUrl ? (
                <a
                  href={trSourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-4"
                >
                  Türkçe kaynak ↗
                </a>
              ) : null}
            </div>
          </section>
        </div>
      ) : null}

      <Reader
        chapter={order}
        initialLang={initialLang}
        en={{
          heading: chapter.en.heading,
          sourceUrl: enSourceUrl,
          errorMessage: chapter.en.errorMessage,
          hasContent: Boolean(chapter.en.contentHtml.trim()),
        }}
        tr={{
          heading: chapter.tr.heading,
          sourceUrl: trSourceUrl,
          errorMessage: chapter.tr.errorMessage,
          hasContent: Boolean(chapter.tr.contentHtml.trim()),
        }}
        alignedParagraphs={chapter.alignedParagraphs}
      />

      <div className="container mx-auto mb-12 px-3.5 py-6">
        <Buttons
          novelId={novel.id}
          chapter={order}
          maxChapter={novel.totalChapters}
        />
      </div>
    </div>
  );
}
