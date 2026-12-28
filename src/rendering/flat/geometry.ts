import type { Position } from "geojson";
import type { SupportedGeometry } from "../../types";

// The atlas can use -180 on a ring's eastern edge and +180 on the
// western one. Keep successive points on the same copy of the map.
function unwrap(ring: Position[]) {
  if (!ring.some(([x], i) => i > 0 && Math.abs(x - ring[i - 1][0]) > 180))
    return ring;
  let previous = ring[0][0];
  return ring.map(([x, y]) => {
    previous = x + 360 * Math.round((previous - x) / 360);
    return [previous, y];
  });
}

export function flatGeometry(geometry: SupportedGeometry): SupportedGeometry {
  return geometry.type === "Polygon"
    ? { type: "Polygon", coordinates: geometry.coordinates.map(unwrap) }
    : {
        type: "MultiPolygon",
        coordinates: geometry.coordinates.map((p) => p.map(unwrap)),
      };
}
