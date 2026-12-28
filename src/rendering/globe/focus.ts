import type { GameRegion, SupportedGeometry, View } from "../../types";

export function focusView(
  region: GameRegion,
  fov: number,
  aspect: number,
): View {
  if (region.marker) return { ...region.marker, altitude: 0.22 };
  const { points, west, east, minLat, maxLat } = regionBounds(region.geometry!);
  const lng = (((west + east) / 2 + 540) % 360) - 180;
  const lat = (minLat + maxLat) / 2;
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

export function regionBounds(geometry: SupportedGeometry) {
  const points =
    geometry.type === "Polygon"
      ? geometry.coordinates[0]
      : geometry.coordinates.flatMap((p) => p[0]);
  const longitudes = points.map(([lng]) => lng).sort((a, b) => a - b);
  // Cut the circle at its widest empty gap, including the date line.
  let gap = 0,
    west = 0,
    minLat = 90,
    maxLat = -90;
  longitudes.forEach((end, i) => {
    const start = i
      ? longitudes[i - 1]
      : longitudes[longitudes.length - 1] - 360;
    if (end - start > gap) {
      gap = end - start;
      west = end;
    }
    minLat = Math.min(minLat, points[i][1]);
    maxLat = Math.max(maxLat, points[i][1]);
  });
  return { points, west, east: west + 360 - gap, minLat, maxLat };
}
