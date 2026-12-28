import { useEffect, useState } from "react";

// Safari can pan the visual viewport to the answer field without resizing
// the layout viewport. Other browsers resize both when the keyboard opens.
export function useMapKeyboard() {
  const [bounds, setBounds] = useState<{ top: number; height: number }>();
  useEffect(() => {
    const viewport = window.visualViewport;
    const touch = matchMedia("(any-pointer: coarse)");
    let frame = 0;
    function measure() {
      const height = viewport?.height ?? innerHeight;
      if (
        touch.matches &&
        document.activeElement?.id === "guess" &&
        (!viewport || viewport.scale === 1) &&
        (height <= 570 || innerHeight - height > 100)
      ) {
        setBounds({ top: viewport?.offsetTop ?? 0, height });
      } else {
        setBounds(undefined);
      }
    }
    function update() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    }
    const controller = new AbortController();
    const options = { signal: controller.signal };
    document.addEventListener("focusin", update, options);
    document.addEventListener("focusout", update, options);
    window.addEventListener("resize", update, options);
    viewport?.addEventListener("resize", update, options);
    viewport?.addEventListener("scroll", update, options);
    return () => {
      controller.abort();
      cancelAnimationFrame(frame);
    };
  }, []);
  return bounds;
}
