import Link from "next/link";
import { redirect } from "next/navigation";
import { NewNovelDialog } from "../components/NewNovelDialog";
import { requireSession } from "../lib/auth";
import { getLibraryCards } from "../lib/library/service";
import { logoutAction } from "./library-actions";

export const dynamic = "force-dynamic";

type SearchParams = { ch?: string; lang?: "tr" | "en" };

export default async function LibraryPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await requireSession();
  const query = (await searchParams) ?? {};

  // Eski yer imleri yeni kalıcı okuyucu URL'sine taşınır.
  if (query.ch) {
    const order = Math.min(
      1432,
      Math.max(1, Math.floor(Number(query.ch) || 1))
    );
    const language = query.lang === "tr" ? "tr" : "en";
    redirect(
      `/novels/lord-of-mysteries/chapters/${order}?lang=${language}`
    );
  }

  const cards = await getLibraryCards();

  return (
    <main className="min-h-screen bg-[#1c1c1c] text-white">
      <header className="border-b border-white/10 bg-[#222]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-5 px-5 py-5 sm:px-8">
          <div>
            <Link
              href="/"
              className="text-xs font-black tracking-[0.25em] text-[#f32d2d]"
            >
              LOM
            </Link>
            <p className="mt-1 hidden text-sm text-white/45 sm:block">
              İngilizce × Türkçe özel novel kütüphanesi
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-white/45 sm:inline">
              {session.username}
            </span>
            <NewNovelDialog />
            <form action={logoutAction}>
              <button
                type="submit"
                className="rounded-md border border-white/15 px-4 py-3 text-sm text-white/65 transition hover:bg-white/5 hover:text-white"
              >
                Çıkış
              </button>
            </form>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
        <div className="mb-7 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/35">
              Kütüphane
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">
              Kaldığın yerden devam et
            </h1>
          </div>
          <p className="text-sm text-white/35">{cards.length} novel</p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {cards.map(({ novel, currentOrder, progress }) => {
            const progressPercentage = Math.min(
              100,
              (currentOrder / Math.max(1, novel.totalChapters)) * 100
            );
            const continueHref = `/novels/${novel.id}/chapters/${currentOrder}`;
            return (
              <article
                key={novel.id}
                className="group rounded-xl border border-white/10 bg-[#272727] p-6 shadow-[0_16px_50px_rgba(0,0,0,0.16)] transition hover:border-white/20"
              >
                <div className="flex items-start justify-between gap-5">
                  <div className="min-w-0">
                    <h2 className="truncate text-xl font-semibold">
                      {novel.title}
                    </h2>
                    <p className="mt-1 truncate text-sm text-white/45">
                      {novel.author}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full border border-white/10 bg-black/15 px-3 py-1 text-xs text-white/45">
                    {novel.status === "completed" ? "Tamamlandı" : "Devam ediyor"}
                  </span>
                </div>

                <div className="mt-8">
                  <div className="mb-2 flex items-center justify-between text-sm">
                    <span className="text-white/45">Okuma ilerlemesi</span>
                    <strong>
                      {currentOrder}/{novel.totalChapters}
                    </strong>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-[#f32d2d]"
                      style={{ width: `${progressPercentage}%` }}
                    />
                  </div>
                  <p className="mt-3 text-xs text-white/30">
                    {progress.readCanonicalChapterIds.length} bölüm ziyaret edildi
                  </p>
                </div>

                <Link
                  href={continueHref}
                  className="mt-7 flex w-full items-center justify-between rounded-md bg-white px-4 py-3 font-semibold text-black transition group-hover:bg-[#f32d2d]"
                >
                  <span>Okumaya devam et · Bölüm {currentOrder}</span>
                  <span aria-hidden="true">→</span>
                </Link>
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}
