import type { GameRegion, View } from "../../types";
import { regionBounds } from "../../loaders/bounds";

export function focusView(
  region: GameRegion,
  fov: number,
  aspect: number,
): View {
  if (region.marker) return { ...region.marker, altitude: 0.22 };
  const { points, center } = regionBounds(region.geometry!);
  const { lat, lng } = center;
  const rad = Math.PI / 180;
  const coverage = 0.78 * Math.tan((fov * rad) / 2);
  let altitude = 0.19;
  for (const [x, y] of points) {
    const delta = (x - lng) * rad;
    const a = Math.cos(y * rad) * Math.cos(delta);
    const b = Math.sin(y * rad);
    const horizontal = Math.cos(y * rad) * Math.sin(delta);
    const vertical = b * Math.cos(lat * rad) - a * Math.sin(lat * rad);
    const depth = b * Math.sin(lat * rad) + a * Math.cos(lat * rad);
    altitude = Math.max(
      altitude,
      depth -
        1 +
        Math.max(Math.abs(horizontal) / aspect, Math.abs(vertical)) / coverage,
    );
  }
  return { lat, lng, altitude: Math.min(altitude, 2.8) };
}
