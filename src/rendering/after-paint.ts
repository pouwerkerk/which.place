// A single animation frame runs before paint. Yield a full frame so the
// browser can display the pending UI before starting synchronous map work.
export function afterPaint(run: () => void) {
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(run);
  });
  return () => cancelAnimationFrame(frame);
}
