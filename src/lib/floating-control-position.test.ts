import assert from "node:assert/strict";
import test from "node:test";
import {
  clampFloatingControlPosition,
  getViewportAnchoredPagePosition,
} from "./floating-control-position";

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

test("keeps the screen position stable while Safari moves the visual viewport", () => {
  const controlPosition = { x: 330, y: 620 };

  for (const viewportOffset of [
    { x: 0, y: 320 },
    { x: 0, y: 366 },
  ]) {
    const pagePosition = getViewportAnchoredPagePosition(
      controlPosition,
      viewportOffset
    );

    assert.deepEqual(
      {
        x: pagePosition.x - viewportOffset.x,
        y: pagePosition.y - viewportOffset.y,
      },
      controlPosition
    );
  }
});
