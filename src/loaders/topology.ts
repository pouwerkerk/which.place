import type { Feature } from "geojson";
import type { Topology } from "topojson-specification";
import { feature } from "topojson-client";
import type { SupportedGeometry } from "../types";

export function regionsFromTopology(atlas: Topology, key: string) {
  const shapes = atlas.objects[key];
  if (shapes?.type !== "GeometryCollection")
    throw new Error("Map data unavailable");
  return feature(atlas, shapes).features.filter(
    (item): item is Feature<SupportedGeometry> =>
      item.geometry.type === "Polygon" || item.geometry.type === "MultiPolygon",
  );
}
