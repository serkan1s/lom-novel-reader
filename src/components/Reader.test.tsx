import assert from "node:assert/strict";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Reader from "./Reader";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

test("keeps the floating control hidden until its saved position is resolved", () => {
  const html = renderToStaticMarkup(
    React.createElement(Reader, {
      chapter: 1,
      initialLang: "tr",
      en: { heading: "Chapter 1", hasContent: false },
      tr: { heading: "Bölüm 1", hasContent: false },
      alignedParagraphs: [],
    })
  );
  const controlMarkup = html.slice(
    html.indexOf("data-floating-language-control"),
    html.indexOf("</button>")
  );

  assert.match(controlMarkup, /style="visibility:hidden"/);
  assert.doesNotMatch(controlMarkup, /right:0/);
  assert.match(controlMarkup, /invisible scale-100/);
  assert.doesNotMatch(controlMarkup, /invisible scale-75/);
});
