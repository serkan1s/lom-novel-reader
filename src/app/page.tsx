// app/page.tsx
import { Buttons } from "../components/Buttons";
import Reader from "../components/Reader";
import { createAlignedParagraphs } from "../lib/align-paragraphs";
import { fetchEN, fetchTR } from "./actions";

export const dynamic = "force-dynamic";

type SearchParams = { ch?: string; lang?: "tr" | "en" };

const MAX_CHAPTER = 1432;

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = (await searchParams) ?? {};
  const rawChapter = Number(sp.ch ?? 1);
  const chapter = Number.isFinite(rawChapter)
    ? Math.min(MAX_CHAPTER, Math.max(1, Math.floor(rawChapter)))
    : 1;
  const initialLang: "tr" | "en" = sp.lang === "tr" ? "tr" : "en";

  // 🔴 Tek seferde iki kaynaktan çek
  const [en, tr] = await Promise.all([fetchEN(chapter), fetchTR(chapter)]);
  const alignedParagraphs = createAlignedParagraphs(
    en.contentHtml,
    tr.contentHtml
  );
  const enReaderData = {
    heading: en.heading,
    sourceUrl: en.sourceUrl,
    errorMessage: en.errorMessage,
    hasContent: Boolean(en.contentHtml.trim()),
  };
  const trReaderData = {
    heading: tr.heading,
    sourceUrl: tr.sourceUrl,
    errorMessage: tr.errorMessage,
    hasContent: Boolean(tr.contentHtml.trim()),
  };

  return (
    <div className="min-h-screen bg-[#262626] text-white">
      <div className="container mx-auto px-6 py-4">
        <Buttons chapter={chapter} maxChapter={MAX_CHAPTER} />
      </div>

      {/* client tarafında dil anahtarlama; ağ isteği YOK */}
      <Reader
        chapter={chapter}
        initialLang={initialLang}
        en={enReaderData}
        tr={trReaderData}
        alignedParagraphs={alignedParagraphs}
      />

      <div className="container mx-auto px-6 py-6 mb-12">
        <Buttons chapter={chapter} maxChapter={MAX_CHAPTER} />
      </div>
    </div>
  );
}
