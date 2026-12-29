import type { GameRegion, View } from "../../types";

// One cell per degree, with the south pole at v=0 like the globe's UVs.
const WIDTH = 360;
const HEIGHT = 180;
const RAD = Math.PI / 180;
const clamp = (x: number, low: number, high: number) =>
  Math.max(low, Math.min(high, x));
const wrap = (x: number) => ((x % WIDTH) + WIDTH) % WIDTH;
const cell = (lng: number, lat: number) =>
  wrap(Math.floor(lng + 180)) + WIDTH * clamp(Math.floor(lat + 90), 0, 179);

// Keep this shared geography code independent of either renderer.
type Direction = [number, number, number];

function direction(lat: number, lng: number): Direction {
  const radius = Math.cos(lat * RAD);
  return [
    radius * Math.sin(lng * RAD),
    Math.sin(lat * RAD),
    radius * Math.cos(lng * RAD),
  ];
}

function dot(a: Direction, b: Direction) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

// Rasterize the outside of each polygon, including islands smaller than a
// pixel. Unwrap each edge before filling so Fiji doesn't span the whole map.
function fillRing(grid: Uint8Array, ring: number[][]) {
  const rows = new Map<number, number[]>();
  let x = ring[0][0];
  let y = ring[0][1];
  for (const [lng, lat] of ring) {
    grid[cell(lng, lat)] = 1;
    const next = x + wrap(lng - x + 180) - 180;
    for (
      let j = Math.ceil(Math.min(y, lat) - 0.5);
      j + 0.5 < Math.max(y, lat);
      j++
    ) {
      const cuts = rows.get(j) ?? [];
      cuts.push(x + ((next - x) * (j + 0.5 - y)) / (lat - y));
      rows.set(j, cuts);
    }
    x = next;
    y = lat;
  }
  for (const [lat, cuts] of rows) {
    cuts.sort((a, b) => a - b);
    for (let i = 1; i < cuts.length; i += 2) {
      for (let lng = Math.floor(cuts[i - 1]); lng <= cuts[i]; lng++)
        grid[cell(lng, lat)] = 1;
    }
  }
}

// First find the closest playable longitude in each row, wrapping at 180°.
// Then search nearby rows, accounting for shorter parallels near the poles.
// Values saturate at 25.5° where the visual fade is already complete.
function distances(grid: Uint8Array) {
  const horizontal = new Float32Array(grid.length);
  for (let row = 0; row < grid.length; row += WIDTH) {
    const scale = Math.cos((row / WIDTH - 89.5) * RAD);
    let gap = Infinity;
    for (let x = -WIDTH; x < WIDTH; x++) {
      const i = row + wrap(x);
      gap = grid[i] ? 0 : gap + 1;
      horizontal[i] = gap * scale;
    }
    gap = Infinity;
    for (let x = 2 * WIDTH - 1; x >= 0; x--) {
      const i = row + wrap(x);
      gap = grid[i] ? 0 : gap + 1;
      horizontal[i] = Math.min(horizontal[i], gap * scale);
    }
  }
  const pixels = new Uint8Array(grid.length);
  for (let i = 0; i < pixels.length; i++) {
    let squared = 25.5 ** 2;
    for (let dy = -25; dy <= 25; dy++) {
      const j = i + dy * WIDTH;
      if (j < 0 || j >= grid.length || dy * dy >= squared) continue;
      squared = Math.min(squared, dy * dy + horizontal[j] ** 2);
    }
    pixels[i] = Math.round(Math.sqrt(squared) * 10);
  }
  return pixels;
}

export function playArea(regions: GameRegion[]) {
  const grid = new Uint8Array(WIDTH * HEIGHT);
  for (const { geometry, marker } of regions) {
    if (marker) grid[cell(marker.lng, marker.lat)] = 1;
    if (!geometry) continue;
    const polygons =
      geometry.type === "Polygon"
        ? [geometry.coordinates]
        : geometry.coordinates;
    for (const [outer] of polygons) fillRing(grid, outer);
  }
  const targets: Direction[] = [];
  grid.forEach((inside, i) => {
    if (inside)
      targets.push(
        direction(Math.floor(i / WIDTH) - 89.5, (i % WIDTH) - 179.5),
      );
  });
  if (!targets.length) return null;
  const pixels = distances(grid);
  const distance = ({ lng, lat }: Pick<View, "lng" | "lat">) =>
    pixels[cell(lng, lat)] / 10;
  const margin = ({ altitude }: View) => clamp(altitude * 10, 2, 15);

  function rebound(view: View, edge?: View): View | null {
    if (distance(view) <= margin(view)) return null;
    // Retrace the gesture. A long drag east from Maine can otherwise
    // find Alaska closer via the pole. Pinch gestures may change the zoom.
    if (edge && distance(edge) <= margin(view)) {
      return { ...edge, altitude: view.altitude };
    }
    // A zoom or an interrupted flight may start outside the new margin.
    const eye = direction(view.lat, view.lng);
    let closest = targets[0];
    for (const point of targets) {
      if (dot(eye, point) > dot(eye, closest)) closest = point;
    }
    const angle = Math.acos(clamp(dot(eye, closest), -1, 1));
    if (angle <= margin(view) * RAD) return null;
    // Spherical interpolation, stopping just inside the margin. The
    // common scale factor cancels when converting back to angles.
    const inset = margin(view) * RAD * 0.55;
    const a = Math.sin(inset),
      b = Math.sin(angle - inset);
    const [x, y, z] = eye.map((v, i) => a * v + b * closest[i]);
    return {
      lng: Math.atan2(x, z) / RAD,
      lat: Math.atan2(y, Math.hypot(x, z)) / RAD,
      altitude: view.altitude,
    };
  }

  return { pixels, distance, margin, rebound };
}

export type PlayArea = ReturnType<typeof playArea>;
