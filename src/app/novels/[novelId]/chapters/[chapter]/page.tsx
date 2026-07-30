import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { Buttons } from "../../../../../components/Buttons";
import Reader from "../../../../../components/Reader";
import { requireSession } from "../../../../../lib/auth";
import { getNovel } from "../../../../../lib/library/repository";
import {
  prepareChapter,
  prepareNextChapters,
  recordChapterVisit,
} from "../../../../../lib/library/service";

export const dynamic = "force-dynamic";

type ReaderPageProps = {
  params: Promise<{ novelId: string; chapter: string }>;
  searchParams: Promise<{ lang?: "tr" | "en" }>;
};

export default async function NovelChapterPage({
  params,
  searchParams,
}: ReaderPageProps) {
  await requireSession();
  const route = await params;
  const novel = await getNovel(route.novelId);
  if (!novel) notFound();

  const order = Number(route.chapter);
  if (!Number.isInteger(order) || order < 1 || order > novel.totalChapters) {
    notFound();
  }
  const canonical = novel.canonicalChapters.find(
    (candidate) => candidate.order === order
  );
  if (!canonical) notFound();

  const requestedLanguage = (await searchParams).lang;
  const initialLang = requestedLanguage === "tr" ? "tr" : "en";

  let prepared;
  try {
    prepared = await prepareChapter(novel.id, order);
  } catch (error) {
    const sourceLinks = [
      ...canonical.enRefs.map((reference) => reference.url),
      ...canonical.trRefs.map((reference) => reference.url),
      ...Object.values(novel.sourceRoots),
    ].filter((url): url is string => Boolean(url));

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
              {novel.title} · {order}/{novel.totalChapters}
            </h1>
            <p className="mt-3 leading-7 text-amber-50/80">
              {error instanceof Error
                ? error.message
                : "Kaynaklar şu anda okunamadı. Sayfayı yenileyerek tekrar deneyebilirsin."}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              {Array.from(new Set(sourceLinks)).map((url, index) => (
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

  await recordChapterVisit(novel.id, canonical.id);
  after(() => prepareNextChapters(novel.id, order));

  const enSourceUrl =
    prepared.en.sourceUrls[0] ?? novel.sourceRoots.en;
  const trSourceUrl =
    prepared.tr.sourceUrls[0] ?? novel.sourceRoots.tr;

  return (
    <div className="min-h-screen bg-[#262626] text-white">
      <div className="container mx-auto px-3.5 py-4">
        <Buttons
          novelId={novel.id}
          chapter={order}
          maxChapter={novel.totalChapters}
        />
      </div>

      {prepared.status === "warning" ? (
        <div className="container mx-auto px-3.5">
          <section
            role="alert"
            className="rounded-lg border border-amber-300/35 bg-amber-400/10 px-5 py-4 text-sm text-amber-50"
          >
            <strong className="block text-base">
              Bu bölüm iki dilde tam uyuşmuyor olabilir
            </strong>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-amber-50/75">
              {prepared.warningReasons.map((reason) => (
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
          heading: prepared.en.heading,
          sourceUrl: enSourceUrl,
          errorMessage: prepared.en.errorMessage,
          hasContent: Boolean(prepared.en.contentHtml.trim()),
        }}
        tr={{
          heading: prepared.tr.heading,
          sourceUrl: trSourceUrl,
          errorMessage: prepared.tr.errorMessage,
          hasContent: Boolean(prepared.tr.contentHtml.trim()),
        }}
        alignedParagraphs={prepared.alignedParagraphs}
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
