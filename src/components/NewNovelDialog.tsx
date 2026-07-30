"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { createNovelAction } from "../app/library-actions";
import {
  saveBrowserChapter,
  saveBrowserNovel,
} from "../lib/library/browser-storage";
import type { CreateNovelResult } from "../lib/library/types";

function CreateButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="h-12 rounded-md bg-[#f32d2d] px-5 font-semibold text-black transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60"
    >
      {pending ? "Kaynaklar kontrol ediliyor…" : "Ara ve oluştur"}
    </button>
  );
}

export function NewNovelDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [saved, setSaved] = useState(false);
  const initialState: CreateNovelResult = { status: "idle" };
  const [state, action] = useActionState(createNovelAction, initialState);

  useEffect(() => {
    if (state.status !== "success") return;
    let active = true;
    void (async () => {
      saveBrowserNovel(state.novel);
      await Promise.all(state.chapters.map(saveBrowserChapter));
      if (active) {
        setSaved(true);
        dialog.current?.scrollTo({ top: 0 });
      }
    })();
    return () => {
      active = false;
    };
  }, [state]);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSaved(false);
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
        className="m-auto w-[min(680px,calc(100%-2rem))] rounded-xl border border-white/15 bg-[#262626] p-0 text-white shadow-2xl backdrop:bg-black/75"
      >
        <div className="p-6 sm:p-8">
          <div className="flex items-start justify-between gap-6">
            <div>
              <p className="text-xs font-bold tracking-[0.18em] text-white/40">
                YENİ NOVEL
              </p>
              <h2 className="mt-2 text-2xl font-semibold">
                İki dili birlikte bul
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-white/55">
                3 İngilizce ve 3 Türkçe kaynak taranır. İlk 3 bölümde
                paragraflar birebir uyuşursa novel bu tarayıcıya kaydedilir.
              </p>
              <p className="mt-2 max-w-xl text-xs leading-5 text-white/35">
                EN: Royal Road, NovelBin, NovelRoll · TR: Novel Türk, Novel
                Oku TR, Novel Gecesi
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

          <form action={action} className="mt-7">
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <input
                name="title"
                required
                minLength={2}
                maxLength={120}
                placeholder="Örn. The Perfect Run"
                className="h-12 rounded-md border border-white/15 bg-black/20 px-4 outline-none transition placeholder:text-white/25 focus:border-white/45"
              />
              <CreateButton />
            </div>
          </form>

          {state.status === "error" ? (
            <div
              role="alert"
              className="mt-5 rounded-md border border-red-400/35 bg-red-500/10 p-4 text-sm leading-6 text-red-100"
            >
              <strong className="block">Novel oluşturulamadı</strong>
              {state.message}
            </div>
          ) : null}

          {state.status === "success" && saved ? (
            <div className="mt-5 flex flex-col gap-4 rounded-md border border-emerald-300/30 bg-emerald-400/10 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm leading-6 text-emerald-50">
                <strong className="block">✓ Uyuşma var</strong>
                {state.message}
              </div>
              <Link
                href={`/novels/${state.novelId}/chapters/1`}
                className="shrink-0 rounded-md bg-white px-4 py-2 font-semibold text-black"
              >
                Bölüm 1’i aç →
              </Link>
            </div>
          ) : null}
        </div>
      </dialog>
    </>
  );
}
