import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeTitle,
  sanitizeStoryHtml,
  titleScore,
} from "./clean";
import { fetchSourceText, SourceFetchError } from "./http";

test("normalizes novel titles for deterministic matching", () => {
  assert.equal(normalizeTitle("  The—Perfect RUN! "), "the perfect run");
  assert.equal(titleScore("The Perfect Run", "The Perfect Run"), 1);
  assert.equal(titleScore("Lord of Mysteries", "Lord of the Mysteries"), 0.98);
  assert.ok(titleScore("Perfect Run", "The Perfect Run") >= 0.85);
});

test("keeps story formatting while removing executable or remote markup", () => {
  const result = sanitizeStoryHtml(`
    <script>alert("no")</script>
    <p class="chapter">Hello <strong data-id="1">Ryan</strong>.</p>
    <p><img src="https://tracker.invalid/pixel">Second line.</p>
    <iframe src="https://tracker.invalid"></iframe>
  `);

  assert.equal(
    result,
    "<p>Hello <strong>Ryan</strong>.</p>\n<p>Second line.</p>"
  );
  assert.doesNotMatch(result, /script|iframe|img|data-id|class=/);
});

test("rejects non-allowlisted source URLs before making a request", async () => {
  await assert.rejects(
    fetchSourceText("https://example.com/chapter/1"),
    (error: unknown) =>
      error instanceof SourceFetchError &&
      error.code === "invalid-content"
  );
});
