import type { GlobeMethods } from "react-globe.gl";
import { MathUtils, type PerspectiveCamera } from "three";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import GeoJsonGeometry from "three-geojson-geometry";
import type { GameRegion } from "../../types";

export const CAP_ALTITUDE = 0.0006;
export const CURVATURE = 1.5;

// Limit markers to roughly 10 CSS pixels in radius at the center of the
// view. Quantize to avoid rebuilding the points on every animation frame.
export function markerRadiusDegrees(
  camera: PerspectiveCamera,
  radius: number,
  height: number,
) {
  const altitude = camera.position.length() / radius - 1;
  const span = 2 * altitude * Math.tan(MathUtils.degToRad(camera.fov / 2));
  const degrees = MathUtils.radToDeg((10 * span) / height);
  return MathUtils.clamp(Math.round(degrees / 0.04) * 0.04, 0.08, 0.34);
}

// Native WebGL strokes stay one device pixel wide. Batch all region rings into
// one screen-space line mesh with the same curvature as the playable polygons.
export function attachBorders(
  globe: Pick<GlobeMethods, "camera" | "scene" | "controls" | "getGlobeRadius">,
  regions: GameRegion[],
) {
  const coordinates = regions.flatMap(({ geometry }) => {
    if (!geometry) return [];
    return geometry.type === "Polygon"
      ? geometry.coordinates
      : geometry.coordinates.flat();
  });
  if (!coordinates.length) return;
  const radius = globe.getGlobeRadius();
  const rings = new GeoJsonGeometry(
    { type: "MultiLineString", coordinates },
    radius * (1 + CAP_ALTITUDE + 0.0001),
    CURVATURE,
  );
  const positions = rings.toNonIndexed().getAttribute("position");
  const geometry = new LineSegmentsGeometry().setPositions(
    positions.array as Float32Array,
  );
  const material = new LineMaterial({
    color: 0xfffbe5,
    transparent: true,
    opacity: 0.89,
    depthWrite: false,
    // Bias the wide edges toward the camera so the polygon caps don't
    // obscure parts of the stroke, especially at globe scale.
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  const lines = new LineSegments2(geometry, material);
  lines.renderOrder = 1;
  // Leave hover and click detection to the original region polygons.
  lines.raycast = () => {};
  const camera = globe.camera();
  const controls = globe.controls();
  function updateWidth() {
    const altitude = camera.position.length() / radius - 1;
    material.linewidth = 1.1 + 0.85 * Math.max(0, 1 - altitude / 2.08);
  }
  updateWidth();
  controls.addEventListener("change", updateWidth);
  globe.scene().add(lines);
  return () => {
    controls.removeEventListener("change", updateWidth);
    lines.removeFromParent();
    geometry.dispose();
    material.dispose();
  };
}
