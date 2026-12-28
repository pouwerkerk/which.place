import type Map from "ol/Map";
import { fromLonLat, toLonLat, transformExtent } from "ol/proj";
import { unByKey } from "ol/Observable";
import type { GeographicMode, GameRegion, View } from "../../types";
import { regionBounds } from "../../loaders/bounds";
import type { PlayArea } from "../globe/play-area";
import { mapGestures } from "../map-gestures";

export const duration = (ms: number) =>
  matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : ms;

export function frame(
  map: Map,
  mode: GeographicMode,
  target: GameRegion | null,
  animate: boolean,
) {
  const view = map.getView();
  view.cancelAnimations();
  let bounds = mode.flatBounds;
  if (target?.marker) {
    const { lng, lat } = target.marker;
    bounds = [lng - 1, lat - 1, lng + 1, lat + 1];
  } else if (target?.geometry) {
    const { west, east, minLat, maxLat } = regionBounds(target.geometry);
    bounds = [west, minLat, east, maxLat];
  }
  const extent = transformExtent(bounds, "EPSG:4326", "EPSG:3857");
  // Fly to the closest copy of a place on a horizontally wrapping map.
  const world = view.getProjection().getExtent()[2] * 2;
  const x = view.getCenter()?.[0] ?? 0;
  const shift = world * Math.round((x - (extent[0] + extent[2]) / 2) / world);
  extent[0] += shift;
  extent[2] += shift;
  const [width, height] = map.getSize()!;
  if (!width || !height) return;
  // A single world spans 256 CSS pixels at zoom zero.
  const minZoom = Math.log2(width / 256);
  if (view.getMinZoom() !== minZoom) view.setMinZoom(minZoom);
  const compact = width <= 850 && height > 570;
  // Leave a little space around regional frames. A world game can fill
  // the entire width without showing the same islands twice.
  const side =
    width * (target ? 0.14 : mode.id === "world-countries" ? 0 : 0.055);
  const top = Math.min(height * 0.25, compact ? 138 : 96);
  const bottom = Math.min(height * 0.32, compact ? 184 : 142);
  view.fit(extent, {
    padding: [top, side, bottom, side],
    maxZoom: 8,
    duration: animate ? duration(440) : undefined,
  });
}

export function flatGestures(map: Map) {
  const view = map.getView();
  return mapGestures(map.getViewport()!, {
    start() {
      view.cancelAnimations();
      view.beginInteraction();
    },
    pan(dx, dy) {
      const resolution = view.getResolution()!;
      view.adjustCenter([dx * resolution, -dy * resolution]);
    },
    pinch(factor, event) {
      const anchor =
        Number.isFinite(event.clientX) && Number.isFinite(event.clientY)
          ? map.getEventCoordinate(event)
          : undefined;
      view.adjustResolution(1 / factor, anchor);
    },
    end: () => view.endInteraction(duration(200)),
  });
}

// Only user gestures should spring back. Programmatic flights may cross
// oceans or end between islands belonging to the same country.
export function regionalPan(map: Map, area: NonNullable<PlayArea>) {
  const view = map.getView();
  let edge: View | undefined;
  function position() {
    const [lng, lat] = toLonLat(view.getCenter()!);
    // Approximate globe altitude from the visible height in Mercator meters.
    const altitude = (view.getResolution()! * map.getSize()![1]) / 5_000_000;
    return { lat, lng, altitude };
  }
  const track = () => {
    const point = position();
    if (!edge || area.distance(point) <= area.margin(point) / 2) edge = point;
  };
  const viewport = map.getViewport()!;
  viewport.addEventListener("wheel", track, true);
  viewport.addEventListener("gesturestart", track);
  const keys = [
    map.on("pointerdrag", track),
    map.on("moveend", () => {
      if (!edge) return;
      const point = position();
      const target = area.rebound(point, edge);
      edge = undefined;
      if (!target) return;
      const center = fromLonLat([target.lng, target.lat]);
      const world = view.getProjection().getExtent()[2] * 2;
      center[0] +=
        world * Math.round((view.getCenter()![0] - center[0]) / world);
      view.animate({ center, duration: duration(440) });
    }),
  ];
  return () => {
    unByKey(keys);
    viewport.removeEventListener("wheel", track, true);
    viewport.removeEventListener("gesturestart", track);
  };
}
