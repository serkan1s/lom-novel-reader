"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import {
  createCatalogNovel,
  searchVerifiedCatalog,
  VERIFIED_NOVEL_CATALOG,
  VERIFIED_NOVEL_CATALOG_META,
} from "../lib/library/catalog";
import { saveBrowserNovel } from "../lib/library/browser-storage";

type Props = {
  addedNovelIds: string[];
};

export function NewNovelDialog({ addedNovelIds }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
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
  const filteredNovels = useMemo(
    () => searchVerifiedCatalog(query),
    [query]
  );

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setQuery("");
          setRecentlyAddedNovelId(null);
          dialog.current?.showModal();
          requestAnimationFrame(() => searchInput.current?.focus());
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
                kaynak sitelerde çalışma anında tekrar yapılmaz.
              </p>
              <p className="mt-2 max-w-xl text-xs leading-5 text-white/35">
                {VERIFIED_NOVEL_CATALOG_META.sourcePoolSize} sitelik kaynak
                havuzu ·{" "}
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

          <div className="mt-6">
            <label
              htmlFor="novel-catalog-search"
              className="text-xs font-semibold uppercase tracking-[0.14em] text-white/45"
            >
              Katalogda ara
            </label>
            <div className="relative mt-2">
              <input
                ref={searchInput}
                id="novel-catalog-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Novel veya yazar adı"
                autoComplete="off"
                className="w-full rounded-md border border-white/15 bg-black/20 px-4 py-3 pr-24 text-white outline-none transition placeholder:text-white/30 focus:border-[#f32d2d] focus:ring-2 focus:ring-[#f32d2d]/20"
              />
              <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-xs text-white/35">
                {filteredNovels.length} sonuç
              </span>
            </div>
          </div>

          <div className="mt-6 grid gap-3">
            {filteredNovels.map((novel) => {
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
                    <p
                      className={`mt-2 text-xs ${
                        novel.verificationStatus === "warning"
                          ? "text-amber-200/65"
                          : "text-emerald-200/60"
                      }`}
                    >
                      {novel.verificationStatus === "warning"
                        ? "△ İlk bölüm kontrol edildi; paragraf bölünmesi farklı"
                        : "✓ İlk bölüm uyumlu"}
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
            {!filteredNovels.length ? (
              <div className="rounded-lg border border-dashed border-white/15 px-5 py-10 text-center">
                <p className="font-semibold">Eşleşen novel bulunamadı</p>
                <p className="mt-2 text-sm text-white/40">
                  İngilizce ad, Türkçe ad veya yazar adıyla tekrar dene.
                </p>
              </div>
            ) : null}
          </div>
        </div>
      </dialog>
    </>
  );
}
