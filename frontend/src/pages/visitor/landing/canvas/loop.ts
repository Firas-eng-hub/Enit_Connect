export type Draw = (ctx: CanvasRenderingContext2D, width: number, height: number, dt: number) => void;

/**
 * Calls `draw` once per frame while the canvas is on screen, in CSS pixels on a sharp backing
 * store. Returns the cleanup.
 */
export function runCanvas(canvas: HTMLCanvasElement, draw: Draw): () => void {
  // jsdom and very old browsers: the page works without the drawings.
  if (typeof IntersectionObserver === 'undefined' || typeof ResizeObserver === 'undefined') return () => {};
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  let width = 0;
  let height = 0;
  let frame = 0;
  let last = 0;

  const resize = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  };
  const step = (now: number) => {
    // A long gap (hidden tab, off screen) must not make everything jump.
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, width, height);
    if (width && height) draw(ctx, width, height, dt);
    frame = requestAnimationFrame(step);
  };

  const resizer = new ResizeObserver(resize);
  const watcher = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    if (!entry.isIntersecting) return;
    last = performance.now();
    frame = requestAnimationFrame(step);
  });
  resize();
  resizer.observe(canvas);
  watcher.observe(canvas);
  return () => {
    cancelAnimationFrame(frame);
    resizer.disconnect();
    watcher.disconnect();
  };
}

export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const easeInOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
export const easeOut = (k: number) => 1 - Math.pow(1 - k, 3);
/** Where `value` is between `from` (0) and `to` (1). */
export const span = (value: number, from: number, to: number) => clamp((value - from) / (to - from));
/** Moves toward a target at the same speed whatever the frame rate. */
export const approach = (value: number, target: number, rate: number, dt: number) =>
  mix(value, target, 1 - Math.exp(-rate * dt));
