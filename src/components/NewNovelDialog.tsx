"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import {
  createCatalogNovel,
  VERIFIED_NOVEL_CATALOG,
} from "../lib/library/catalog";
import { saveBrowserNovel } from "../lib/library/browser-storage";

type Props = {
  addedNovelIds: string[];
};

export function NewNovelDialog({ addedNovelIds }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [recentlyAddedNovelId, setRecentlyAddedNovelId] = useState<
    string | null
  >(null);
  const addedIds = useMemo(
    () => new Set(addedNovelIds),
    [addedNovelIds]
  );
  const recentlyAdded = VERIFIED_NOVEL_CATALOG.find(
    (novel) => novel.id === recentlyAddedNovelId
  );

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setRecentlyAddedNovelId(null);
          dialog.current?.showModal();
        }}
        className="whitespace-nowrap rounded-md bg-[#f32d2d] px-4 py-3 font-semibold text-black transition hover:brightness-110 sm:px-5"
      >
        + Yeni novel
      </button>
      <dialog
        ref={dialog}
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current.close();
        }}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(760px,calc(100%-2rem))] overflow-y-auto rounded-xl border border-white/15 bg-[#262626] p-0 text-white shadow-2xl backdrop:bg-black/75"
      >
        <div className="p-6 sm:p-8">
          <div className="flex items-start justify-between gap-6">
            <div>
              <p className="text-xs font-bold tracking-[0.18em] text-white/40">
                YENİ NOVEL
              </p>
              <h2 className="mt-2 text-2xl font-semibold">
                Uyumlu noveller
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-white/55">
                Bu katalog yayınlanırken iki dilin ilk bölümü kontrol edildi.
                Küçük paragraf bölme farkları kabul edildi; başlık araması
                çalışma anında tekrar yapılmaz.
              </p>
              <p className="mt-2 max-w-xl text-xs leading-5 text-white/35">
                EN: NovelBin · TR: Novel Oku TR / Novel Gecesi ·{" "}
                {VERIFIED_NOVEL_CATALOG.length} doğrulanmış novel
              </p>
            </div>
            <button
              type="button"
              aria-label="Kapat"
              onClick={() => dialog.current?.close()}
              className="rounded-md border border-white/10 px-3 py-2 text-white/60 hover:bg-white/5"
            >
              ✕
            </button>
          </div>

          {recentlyAdded ? (
            <div className="mt-6 flex flex-col gap-4 rounded-md border border-emerald-300/30 bg-emerald-400/10 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm leading-6 text-emerald-50">
                <strong className="block">✓ Okumaya eklendi</strong>
                {recentlyAdded.title} artık ana sayfada.
              </div>
              <Link
                href={`/novels/${recentlyAdded.id}/chapters/1`}
                className="shrink-0 rounded-md bg-white px-4 py-2 font-semibold text-black"
              >
                Bölüm 1’i aç →
              </Link>
            </div>
          ) : null}

          <div className="mt-6 grid gap-3">
            {VERIFIED_NOVEL_CATALOG.map((novel) => {
              const isAdded =
                addedIds.has(novel.id) || recentlyAddedNovelId === novel.id;
              return (
                <article
                  key={novel.id}
                  className="flex flex-col gap-4 rounded-lg border border-white/10 bg-black/15 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold">{novel.title}</h3>
                      <span className="rounded-full border border-white/10 px-2 py-0.5 text-[11px] text-white/40">
                        {novel.totalChapters} bölüm
                      </span>
                    </div>
                    <p className="mt-1 truncate text-sm text-white/40">
                      {novel.author}
                    </p>
                    {novel.titleTr !== novel.title ? (
                      <p className="mt-1 truncate text-sm text-white/55">
                        Türkçe: {novel.titleTr}
                      </p>
                    ) : null}
                    <p className="mt-2 text-xs text-emerald-200/60">
                      ✓ İlk bölüm uyumlu
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isAdded}
                    onClick={() => {
                      saveBrowserNovel(createCatalogNovel(novel));
                      setRecentlyAddedNovelId(novel.id);
                      dialog.current?.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="shrink-0 rounded-md bg-[#f32d2d] px-4 py-2.5 font-semibold text-black transition hover:brightness-110 disabled:cursor-default disabled:bg-white/10 disabled:text-white/35"
                  >
                    {isAdded ? "Kütüphanede" : "Okumaya ekle"}
                  </button>
                </article>
              );
            })}
          </div>
        </div>
      </dialog>
    </>
  );
}
