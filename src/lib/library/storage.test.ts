import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { updateJson } from "./storage";

test("serializes concurrent local updates without losing data", async (context) => {
  const directory = await mkdtemp(path.join(tmpdir(), "lom-storage-test-"));
  const previousDirectory = process.env.LOM_DATA_DIR;
  const previousBlobToken = process.env.BLOB_READ_WRITE_TOKEN;
  process.env.LOM_DATA_DIR = directory;
  delete process.env.BLOB_READ_WRITE_TOKEN;

  context.after(async () => {
    if (previousDirectory === undefined) delete process.env.LOM_DATA_DIR;
    else process.env.LOM_DATA_DIR = previousDirectory;
    if (previousBlobToken === undefined) {
      delete process.env.BLOB_READ_WRITE_TOKEN;
    } else {
      process.env.BLOB_READ_WRITE_TOKEN = previousBlobToken;
    }
    await rm(directory, { recursive: true, force: true });
  });

  await Promise.all(
    Array.from({ length: 12 }, (_, value) =>
      updateJson<{ values: number[] }>(
        "concurrency/progress.json",
        () => ({ values: [] }),
        (current) => ({ values: [...current.values, value] })
      )
    )
  );

  const stored = JSON.parse(
    await readFile(
      path.join(directory, "concurrency/progress.json"),
      "utf8"
    )
  ) as { values: number[] };
  assert.deepEqual(
    [...stored.values].sort((left, right) => left - right),
    Array.from({ length: 12 }, (_, value) => value)
  );
});
