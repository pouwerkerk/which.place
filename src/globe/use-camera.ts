import { useCallback, useEffect, useRef, type RefObject } from "react";
import type { GlobeMethods } from "react-globe.gl";
import type { View } from "../types";
import type { PlayArea } from "./play-area";

// OrbitControls keeps rotating after a swipe. Drain that rotation in one
// update, then restore the visible pose before the next frame or pinch.
export function stopRotation(api: GlobeMethods) {
  const controls = api.controls();
  if (!controls.enableDamping) return;
  const view = api.pointOfView();
  controls.enableDamping = false;
  controls.update();
  controls.enableDamping = true;
  api.pointOfView(view);
  controls.update();
}

// Drive one interruptible movement. A second click starts at the visible
// position, and repeated zoom clicks accumulate even before the first lands.
export function useCamera(
  globe: RefObject<GlobeMethods | undefined>,
  area: PlayArea,
) {
  const frame = useRef(0);
  const destination = useRef<View>();
  const cancel = useCallback(() => {
    cancelAnimationFrame(frame.current);
    destination.current = undefined;
  }, []);
  useEffect(() => cancel, [cancel]);

  const move = useCallback(
    (view: View, duration = 650, spring = false) => {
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
        // A critically damped spring settles without bouncing past a border.
        const ease = spring
          ? (1 - (1 + 7 * t) * Math.exp(-7 * t)) / (1 - 8 * Math.exp(-7))
          : t * t * (3 - 2 * t);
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

  useEffect(() => {
    const api = globe.current;
    if (!api || !area) return;
    const controls = api.controls();
    let dragging = false;
    let edge: View | undefined;
    const start = () => {
      cancel();
      dragging = true;
      edge = api.pointOfView();
    };
    const resist = () => {
      if (!dragging) return;
      const view = api.pointOfView();
      const distance = area.distance(view);
      const margin = area.margin(view);
      if (distance <= margin * 0.5) edge = view;
      const excess = Math.max(0, distance - margin);
      // globe.gl sets the base speed from altitude on every change. Leave
      // enough travel to cross open water to Hawaii or the Pacific islands.
      controls.rotateSpeed = (view.altitude * 0.3) / (1 + excess * 0.075);
    };
    const release = () => {
      if (!dragging) return;
      dragging = false;
      const released = performance.now();
      let previous: View | undefined;
      // OrbitControls can coast across the margin after pointer-up. Only
      // watch user gestures, never a reset, hint, or scripted camera flight.
      const settle = (now: number) => {
        if (now - released >= 90) {
          const view = api.pointOfView();
          if (view.lat === previous?.lat && view.lng === previous.lng) return;
          previous = view;
          const target = area.rebound(view, edge);
          if (target) {
            stopRotation(api);
            move(target, 560, true);
            return;
          }
        }
        if (now - released < 900) frame.current = requestAnimationFrame(settle);
      };
      frame.current = requestAnimationFrame(settle);
    };
    controls.addEventListener("start", start);
    controls.addEventListener("change", resist);
    controls.addEventListener("end", release);
    return () => {
      controls.removeEventListener("start", start);
      controls.removeEventListener("change", resist);
      controls.removeEventListener("end", release);
      controls.rotateSpeed = api.pointOfView().altitude * 0.3;
      cancel();
    };
  }, [area, globe, cancel, move]);

  function zoom(factor: number) {
    const current = destination.current ?? globe.current?.pointOfView();
    if (!current) return;
    const next = {
      ...current,
      altitude: Math.max(0.16, Math.min(3, current.altitude * factor)),
    };
    move(area?.rebound(next) ?? next, 265);
  }
  return { move, zoom, cancel };
}
