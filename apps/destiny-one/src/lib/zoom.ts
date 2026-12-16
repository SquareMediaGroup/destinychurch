// The sums behind pinch to zoom in the photo viewer on Android, where the
// native scroll view can't zoom. Pure, so they're unit-tested. Points and
// offsets are measured from the centre of the screen.

export interface Zoom {
  scale: number;
  x: number;
  y: number;
}
interface Size {
  width: number;
  height: number;
}

export const MAX_ZOOM = 4;
export const FITTED: Zoom = { scale: 1, x: 0, y: 0 };

const between = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** The photo's size when it just fits the screen. */
export function fittedSize(photo: Size | null, screen: Size): Size {
  if (!photo?.width || !photo.height) return screen;
  const k = Math.min(screen.width / photo.width, screen.height / photo.height);
  return { width: photo.width * k, height: photo.height * k };
}

/** Keep within the zoom limits, and never drag the photo's edge past the screen's. */
export function settle(z: Zoom, fitted: Size, screen: Size): Zoom {
  const scale = between(z.scale, 1, MAX_ZOOM);
  const maxX = Math.max(0, (fitted.width * scale - screen.width) / 2);
  const maxY = Math.max(0, (fitted.height * scale - screen.height) / 2);
  // "+ 0" turns -0 into 0.
  return { scale, x: between(z.x, -maxX, maxX) + 0, y: between(z.y, -maxY, maxY) + 0 };
}

/** Zoom to `scale` while the spot that was under `from` ends up under `to`. */
export function zoomAbout(start: Zoom, scale: number, from: { x: number; y: number }, to = from): Zoom {
  const next = between(scale, 1, MAX_ZOOM);
  const k = next / start.scale;
  return { scale: next, x: to.x - (from.x - start.x) * k, y: to.y - (from.y - start.y) * k };
}
