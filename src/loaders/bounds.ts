import type { SupportedGeometry } from "../types";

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
  const east = west + 360 - gap;
  const center = {
    lng: (((west + east) / 2 + 540) % 360) - 180,
    lat: (minLat + maxLat) / 2,
  };
  return { points, west, east, minLat, maxLat, center };
}
