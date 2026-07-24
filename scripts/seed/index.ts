import fs from "fs";
import path from "path";
import * as cheerio from "cheerio";

type Fetched = {
  heading: string;
  contentHtml: string;
  sourceUrl: string;
  errorMessage?: string;
};

const DEFAULT_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.0.0 Safari/537.36";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function safeFetch(url: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (!headers.has("User-Agent")) {
    headers.set("User-Agent", DEFAULT_UA);
  }
  if (!headers.has("Accept")) {
    headers.set("Accept", "*/*");
  }
  if (!headers.has("Accept-Language")) {
    headers.set("Accept-Language", "en-US,en;q=0.9");
  }

  const res = await fetch(url, {
    ...init,
    headers,
  });
  if (!res.ok) {
    throw new Error(`Request failed ${res.status}`);
  }
  return res.text();
}

function escapeHtml(input: string) {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function markdownToHtml(markdown: string) {
  const lines = markdown.split(/\r?\n/);
  const html: string[] = [];
  let paragraph: string[] = [];
  let listItems: string[] = [];

  const formatInline = (text: string) =>
    escapeHtml(text)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>")
      .replace(/`([^`]+)`/g, "<code>$1</code>");

  const flushParagraph = () => {
    if (paragraph.length) {
      html.push(`<p>${formatInline(paragraph.join(" "))}</p>`);
      paragraph = [];
    }
  };

  const flushList = () => {
    if (listItems.length) {
      html.push(`<ul>${listItems.join("")}</ul>`);
      listItems = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    const trimmed = line.trim();
    if (!trimmed) {
      flushParagraph();
      flushList();
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,3})\s+(.*)$/);
    if (headingMatch) {
      flushParagraph();
      flushList();
      const level = Math.min(headingMatch[1].length + 1, 4);
      html.push(`<h${level}>${formatInline(headingMatch[2].trim())}</h${level}>`);
      continue;
    }

    if (/^[-*+]\s+/.test(trimmed)) {
      flushParagraph();
      const itemText = trimmed.replace(/^[-*+]\s+/, "");
      listItems.push(`<li>${formatInline(itemText)}</li>`);
      continue;
    }

    paragraph.push(trimmed);
  }

  flushParagraph();
  flushList();

  return html.join("\n");
}

async function fetchTR(chapter: number): Promise<Fetched> {
  const url = `https://novelokutr.net/novel/lord-of-the-mysteries/cilt-1/bolum-${chapter}`;
  try {
    const html = await safeFetch(url, {
      headers: {
        "Accept-Language": "tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7",
      },
    });
    const $ = cheerio.load(html);
    const content = $(".text-left");
    content.find("script, style, iframe, ins, noscript").remove();

    const firstPText = content
      .find("p")
      .first()
      .text()
      .replace(/["“”]/g, "")
      .trim();
    const titleMatch = firstPText.match(/Bölüm\s*(\d+)\s*[-.:]?\s*(.+)/i);
    const heading = titleMatch ? `Bölüm ${titleMatch[1]} - ${titleMatch[2].trim()}` : `Bölüm ${chapter}`;

    const firstP = content.find("p").first();
    if (firstP.length) {
      let pHtml = firstP.html() ?? "";
      pHtml = pHtml
        .replace(/&quot;/g, '"')
        .replace(/[“”]/g, '"')
        .replace(/[‘’]/g, "'");
      pHtml = pHtml.replace(
        /^\s*["']?\s*Bölüm\s*\d+\s*[^<\n]*\s*(?:<br\s*\/?>|\r?\n)?\s*/i,
        ""
      );
      pHtml = pHtml.replace(/^\s*["']\s*|\s*["']\s*$/g, "");
      firstP.html(pHtml);
      if (!firstP.text().trim()) firstP.remove();
    }

    const contentHtml = content.html() ?? "";
    if (!contentHtml.trim()) {
      throw new Error("Boş içerik döndü");
    }

    return { heading, contentHtml, sourceUrl: url };
  } catch (error) {
    console.warn(`[seed] NovelOkuTR doğrudan erişimi başarısız: ${error}`);
    const proxiedUrl = `https://r.jina.ai/${url}`;
    const proxyText = await safeFetch(proxiedUrl);
    const mIndex = proxyText.indexOf("Markdown Content:");
    if (mIndex >= 0) {
      const markdown = proxyText.slice(mIndex + "Markdown Content:".length).trim();
      const html = markdownToHtml(markdown);
      if (html.trim()) {
        return {
          heading: `Bölüm ${chapter}`,
          contentHtml: html,
          sourceUrl: url,
          errorMessage: "Proxy içeriği kullanıldı.",
        };
      }
    }
    throw new Error(`Proxy fallback başarısız (TR ${chapter})`);
  }
}

const NOVELIGHT_BASE_ID = 34542;

async function fetchEN(chapter: number): Promise<Fetched> {
  const chapterId = NOVELIGHT_BASE_ID + chapter;
  const pageUrl = `https://novelight.net/book/chapter/${chapterId}`;
  const ajaxUrl = `https://novelight.net/book/ajax/read-chapter/${chapterId}`;
  const pageHtml = await safeFetch(pageUrl);
  const ajaxRaw = await safeFetch(ajaxUrl, {
    headers: {
      Accept: "application/json, text/javascript, */*; q=0.01",
      Referer: pageUrl,
      "X-Requested-With": "XMLHttpRequest",
    },
  });

  const $page = cheerio.load(pageHtml);
  const pageTitle = $page("title").first().text().trim();
  let heading = `Chapter ${chapter}`;
  const titleMatch = pageTitle.match(/-\s*(\d+)\s*chapter\s*-\s*(.+)$/i);
  if (titleMatch) {
    heading = `Chapter ${titleMatch[1]} - ${titleMatch[2].trim()}`;
  }

  let ajaxPayload: { class?: string; content?: string } = {};
  try {
    ajaxPayload = JSON.parse(ajaxRaw);
  } catch (error) {
    throw new Error(`NovelLight ajax JSON parse hatası: ${error}`);
  }

  if (!ajaxPayload.content || !ajaxPayload.class) {
    throw new Error("NovelLight ajax beklenen alanları içermiyor");
  }

  const $content = cheerio.load(ajaxPayload.content);
  const root = $content(`.${ajaxPayload.class}`).first();
  if (!root.length) {
    throw new Error("NovelLight içerik kökü bulunamadı");
  }

  root.find("script, style, iframe, ins, noscript").remove();
  root.children("div").each((_, el) => {
    const node = $content(el);
    const html = node.html() ?? "";
    node.replaceWith(`<p>${html}</p>`);
  });
  root
    .children()
    .filter((_, el) => !$content(el).text().trim())
    .remove();

  const contentHtml = root.html() ?? "";
  if (!contentHtml.trim()) {
    throw new Error("NovelLight boş içerik döndü");
  }

  return {
    heading,
    contentHtml,
    sourceUrl: pageUrl,
  };
}

type SeedData = {
  updatedAt?: string;
  chapters?: Record<
    string,
    {
      en: Fetched;
      tr: Fetched;
    }
  >;
};

function loadSeedFile(filePath: string): SeedData {
  if (!fs.existsSync(filePath)) {
    return { chapters: {} };
  }
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as SeedData;
    if (!parsed.chapters) parsed.chapters = {};
    return parsed;
  } catch (error) {
    console.warn("Seed dosyası okunamadı, sıfırdan başlayacak:", error);
    return { chapters: {} };
  }
}

async function seedRange(start: number, end: number, delayMs = 500) {
  if (end < start) throw new Error("End start'tan küçük olamaz");

  const dataDir = path.join(process.cwd(), "data");
  const seedFile = path.join(dataDir, "chapters.json");
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const seed = loadSeedFile(seedFile);
  seed.chapters = seed.chapters ?? {};

  console.log(`Chapters ${start} -> ${end} için seed başlatılıyor...`);

  for (let chapter = start; chapter <= end; chapter++) {
    try {
      process.stdout.write(`\r#${chapter} çekiliyor...`);
      const [en, tr] = await Promise.all([fetchEN(chapter), fetchTR(chapter)]);
      seed.chapters[String(chapter)] = { en, tr };
    } catch (error) {
      console.error(`\n✖ Bölüm ${chapter} alınamadı:`, error);
    }
    if (chapter < end) {
      await sleep(delayMs);
    }
  }

  seed.updatedAt = new Date().toISOString();
  fs.writeFileSync(seedFile, JSON.stringify(seed, null, 2));
  process.stdout.write("\n");
  console.log(`✅ Seed tamamlandı. Dosya: ${seedFile}`);
}

function parseArgs() {
  const args = process.argv.slice(2);
  let start = 1;
  let end = 1;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--start" || arg === "-s") {
      start = Number.parseInt(args[++i] ?? "", 10);
    } else if (arg === "--end" || arg === "-e") {
      end = Number.parseInt(args[++i] ?? "", 10);
    } else if (arg === "--chapter" || arg === "-c") {
      const chapter = Number.parseInt(args[++i] ?? "", 10);
      start = chapter;
      end = chapter;
    } else if (arg === "--delay") {
      const delay = Number.parseInt(args[++i] ?? "", 10);
      if (Number.isFinite(delay)) delayMs = delay;
    }
  }

  if (!Number.isFinite(start) || start <= 0) start = 1;
  if (!Number.isFinite(end) || end < start) end = start;

  return { start, end };
}

let delayMs = 500;

async function main() {
  const { start, end } = parseArgs();
  await seedRange(start, end, delayMs);
}

main().catch((error) => {
  console.error("Seed betiği hata verdi:", error);
  process.exit(1);
});
