export type FloatingControlPosition = {
  x: number;
  y: number;
};

type ViewportSize = {
  width: number;
  height: number;
};

export const clampFloatingControlPosition = (
  position: FloatingControlPosition,
  viewport: ViewportSize,
  controlSize: number,
  verticalGap: number
): FloatingControlPosition => ({
  x: Math.min(
    Math.max(0, position.x),
    Math.max(0, viewport.width - controlSize)
  ),
  y: Math.min(
    Math.max(verticalGap, position.y),
    Math.max(verticalGap, viewport.height - controlSize - verticalGap)
  ),
});

export const getViewportAnchoredPagePosition = (
  position: FloatingControlPosition,
  viewportPageOffset: FloatingControlPosition
): FloatingControlPosition => ({
  x: position.x + viewportPageOffset.x,
  y: position.y + viewportPageOffset.y,
});
