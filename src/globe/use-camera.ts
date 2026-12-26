import { useCallback, useEffect, useRef, type RefObject } from "react";
import type { GlobeMethods } from "react-globe.gl";
import type { View } from "../types";

// Drive one interruptible movement. A second click starts at the visible
// position, and repeated zoom clicks accumulate even before the first lands.
export function useCamera(globe: RefObject<GlobeMethods | undefined>) {
  const frame = useRef(0);
  const destination = useRef<View>();
  const cancel = useCallback(() => {
    cancelAnimationFrame(frame.current);
    destination.current = undefined;
  }, []);
  useEffect(() => cancel, [cancel]);

  const move = useCallback(
    (view: View, duration = 650) => {
      const api = globe.current;
      if (!api) return;
      cancel();
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        api.pointOfView(view);
        return;
      }
      destination.current = view;
      const start = api.pointOfView();
      const delta = ((view.lng - start.lng + 540) % 360) - 180;
      const begin = performance.now();
      function animate(time: number) {
        const t = Math.min(1, Math.max(0, (time - begin) / duration));
        const ease = t * t * (3 - 2 * t);
        globe.current?.pointOfView({
          lat: start.lat + (view.lat - start.lat) * ease,
          lng: start.lng + delta * ease,
          altitude: start.altitude * (view.altitude / start.altitude) ** ease,
        });
        if (t < 1) frame.current = requestAnimationFrame(animate);
        else destination.current = undefined;
      }
      frame.current = requestAnimationFrame(animate);
    },
    [cancel, globe],
  );

  function zoom(factor: number) {
    const current = destination.current ?? globe.current?.pointOfView();
    if (!current) return;
    move(
      {
        ...current,
        altitude: Math.max(0.16, Math.min(3, current.altitude * factor)),
      },
      265,
    );
  }
  return { move, zoom, cancel };
}
