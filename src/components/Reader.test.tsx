import assert from "node:assert/strict";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Reader, {
  getFloatingControlAppearanceClassName,
} from "./Reader";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

const renderReader = () =>
  renderToStaticMarkup(
    React.createElement(Reader, {
      chapter: 1,
      initialLang: "tr",
      en: { heading: "Chapter 1", hasContent: false },
      tr: { heading: "Bölüm 1", hasContent: false },
      alignedParagraphs: [],
    })
  );

const getControlMarkup = () => {
  const html = renderReader();

  return html.slice(
    html.indexOf("data-floating-language-control"),
    html.indexOf("</button>")
  );
};

test("keeps the floating control hidden until its saved position is resolved", () => {
  const controlMarkup = getControlMarkup();

  assert.match(controlMarkup, /style="visibility:hidden"/);
  assert.doesNotMatch(controlMarkup, /right:0/);
  assert.match(controlMarkup, /invisible scale-100/);
  assert.doesNotMatch(controlMarkup, /invisible scale-75/);
});

test("uses native fixed positioning without scroll-following transforms", () => {
  const controlMarkup = getControlMarkup();

  assert.match(controlMarkup, /group fixed/);
  assert.doesNotMatch(controlMarkup, /group absolute/);
  assert.doesNotMatch(controlMarkup, /visual-viewport-page/);
});

test("defines pressed, recent, and idle visual states in that order", () => {
  const pressed = getFloatingControlAppearanceClassName({
    resolved: true,
    visible: true,
    pressed: true,
    recentlyActive: true,
  });
  const recent = getFloatingControlAppearanceClassName({
    resolved: true,
    visible: true,
    pressed: false,
    recentlyActive: true,
  });
  const idle = getFloatingControlAppearanceClassName({
    resolved: true,
    visible: true,
    pressed: false,
    recentlyActive: false,
  });

  assert.match(pressed, /scale-\[1\.30\] bg-white\/55 opacity-80/);
  assert.match(recent, /scale-100 bg-black\/75 opacity-75/);
  assert.match(idle, /scale-100 bg-black\/35 opacity-40/);
  assert.deepEqual(
    [pressed, recent, idle].map((className) =>
      className.match(/bg-(?:white|black)\/\d+/)?.[0]
    ),
    ["bg-white/55", "bg-black/75", "bg-black/35"]
  );
});

test("animates smoothly to the held pressed scale", () => {
  const controlMarkup = getControlMarkup();

  assert.match(
    controlMarkup,
    /transition-\[opacity,scale,background-color,box-shadow\]/
  );
  assert.match(controlMarkup, /duration-300/);
  assert.match(
    controlMarkup,
    /ease-\[cubic-bezier\(0\.22,1,0\.36,1\)\]/
  );
  assert.doesNotMatch(controlMarkup, /floating-control-press/);
});
