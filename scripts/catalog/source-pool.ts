export type CatalogSourceRegistration = {
  key: string;
  language: "en" | "tr";
  root: string;
  mode: "runtime" | "standby";
};

export const CATALOG_SOURCE_POOL: CatalogSourceRegistration[] = [
  {
    key: "novel-bin",
    language: "en",
    root: "https://www.novelbin.cc",
    mode: "runtime",
  },
  {
    key: "novel-full",
    language: "en",
    root: "https://novelfull.com",
    mode: "runtime",
  },
  {
    key: "novel-roll",
    language: "en",
    root: "https://novelroll.com",
    mode: "runtime",
  },
  {
    key: "royal-road",
    language: "en",
    root: "https://www.royalroad.com",
    mode: "runtime",
  },
  {
    key: "novel-buddy",
    language: "en",
    root: "https://novelbuddy.com",
    mode: "standby",
  },
  {
    key: "novel-hall",
    language: "en",
    root: "https://www.novelhall.com",
    mode: "standby",
  },
  {
    key: "free-web-novel",
    language: "en",
    root: "https://freewebnovel.com",
    mode: "standby",
  },
  {
    key: "novel-cool",
    language: "en",
    root: "https://www.novelcool.com",
    mode: "standby",
  },
  {
    key: "light-novel-world",
    language: "en",
    root: "https://www.lightnovelworld.co",
    mode: "standby",
  },
  {
    key: "novel-oku-tr",
    language: "tr",
    root: "https://novelokutr.net",
    mode: "runtime",
  },
  {
    key: "novel-turk",
    language: "tr",
    root: "https://novelturk.com",
    mode: "runtime",
  },
  {
    key: "novel-gecesi",
    language: "tr",
    root: "https://www.novelgecesi.com",
    mode: "runtime",
  },
  {
    key: "nov-zon",
    language: "tr",
    root: "https://novzon.net",
    mode: "standby",
  },
  {
    key: "novel-platform",
    language: "tr",
    root: "https://novelplatform.com.tr",
    mode: "standby",
  },
  {
    key: "merlin-toon",
    language: "tr",
    root: "https://merlintoon.com",
    mode: "standby",
  },
  {
    key: "web-novel-oku",
    language: "tr",
    root: "https://www.webnoveloku.com",
    mode: "standby",
  },
];

if (
  CATALOG_SOURCE_POOL.length < 10 ||
  CATALOG_SOURCE_POOL.length > 20
) {
  throw new Error("Katalog kaynak havuzu 10 ile 20 site arasında olmalı.");
}
