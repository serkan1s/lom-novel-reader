import assert from "node:assert/strict";
import test from "node:test";
import { validateBilingualChapter } from "./validation";

const paragraph = (text: string) => `<p>${text}</p>`;

test("accepts chapters whose story paragraphs match one-for-one", () => {
  const en = [
    paragraph("Ryan entered New Rome."),
    paragraph("He stopped time."),
    paragraph("The run continued."),
  ].join("");
  const tr = [
    paragraph("Ryan Yeni Roma'ya girdi."),
    paragraph("Zamanı durdurdu."),
    paragraph("Koşu devam etti."),
  ].join("");

  const result = validateBilingualChapter(en, tr);

  assert.equal(result.status, "ready");
  assert.equal(result.alignedParagraphs.length, 3);
  assert.deepEqual(result.warningReasons, []);
});

test("keeps a readable result but warns on an exact paragraph mismatch", () => {
  const en = [
    paragraph("First."),
    paragraph("Second."),
    paragraph("Third."),
  ].join("");
  const tr = [
    paragraph("Birinci."),
    paragraph("İkinci."),
    paragraph("Üçüncü."),
    paragraph("Fazladan."),
  ].join("");

  const result = validateBilingualChapter(en, tr);

  assert.equal(result.status, "warning");
  assert.match(result.warningReasons.join(" "), /3 EN \/ 4 TR/);
  assert.ok(result.alignedParagraphs.length > 0);
});

test("accepts small paragraph-boundary differences without a warning", () => {
  const en = Array.from(
    { length: 112 },
    (_, index) =>
      paragraph(
        `English paragraph ${index + 1}. It contains another sentence for alignment.`
      )
  ).join("");
  const tr = Array.from(
    { length: 113 },
    (_, index) =>
      paragraph(
        `Türkçe paragraf ${index + 1}. Hizalama için bir cümle daha içeriyor.`
      )
  ).join("");

  const result = validateBilingualChapter(en, tr);

  assert.equal(result.status, "ready");
  assert.deepEqual(result.warningReasons, []);
});

test("warns when one language is missing without discarding the other", () => {
  const en = [
    paragraph("First."),
    paragraph("Second."),
    paragraph("Third."),
  ].join("");

  const result = validateBilingualChapter(en, "");

  assert.equal(result.status, "warning");
  assert.match(result.warningReasons.join(" "), /Türkçe içerik bulunamadı/);
});
