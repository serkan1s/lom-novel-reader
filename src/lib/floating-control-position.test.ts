import assert from "node:assert/strict";
import test from "node:test";
import { clampFloatingControlPosition } from "./floating-control-position";

test("keeps a dragged control inside the visible viewport", () => {
  assert.deepEqual(
    clampFloatingControlPosition(
      { x: 999, y: 999 },
      { width: 390, height: 844 },
      60,
      12
    ),
    { x: 330, y: 772 }
  );
});
