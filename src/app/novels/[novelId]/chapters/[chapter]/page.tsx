import { Suspense } from "react";
import { NovelChapterClient } from "../../../../../components/NovelChapterClient";

export const preferredRegion = "fra1";

type ReaderPageProps = {
  params: Promise<{ novelId: string; chapter: string }>;
  searchParams: Promise<{ lang?: "tr" | "en" }>;
};

export default async function NovelChapterPage({
  params,
  searchParams,
}: ReaderPageProps) {
  const route = await params;
  const query = await searchParams;
  return (
    <Suspense fallback={null}>
      <NovelChapterClient
        novelId={route.novelId}
        order={Number(route.chapter)}
        initialLang={query.lang === "tr" ? "tr" : "en"}
      />
    </Suspense>
  );
}
