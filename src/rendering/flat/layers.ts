import Feature, { type FeatureLike } from "ol/Feature";
import GeoJSON from "ol/format/GeoJSON";
import Point from "ol/geom/Point";
import MultiPolygon from "ol/geom/MultiPolygon";
import { fromLonLat } from "ol/proj";
import { Circle, Fill, Stroke, Style, Text } from "ol/style";
import { flatGeometry } from "./geometry";
import { regionColors } from "../region-colors";
import type { GameRegion } from "../../types";

const format = new GeoJSON({ featureProjection: "EPSG:3857" });
export function gameFeatures(regions: GameRegion[]) {
  const features: Feature[] = [];
  for (const region of regions) {
    if (region.geometry) {
      features.push(
        new Feature({
          region,
          geometry: format.readGeometry(flatGeometry(region.geometry))!,
        }),
      );
    }
    if (region.marker) {
      const { lng, lat } = region.marker;
      features.push(
        new Feature({ region, geometry: new Point(fromLonLat([lng, lat])) }),
      );
    }
  }
  return features;
}

function gameStyle(color: string, edge: string, zIndex: number, small = false) {
  const shape = new Style({
    fill: new Fill({ color }),
    stroke: new Stroke({ color: edge, width: small ? 0.95 : 1.55 }),
  });
  shape.setZIndex(zIndex);
  const dot = new Style({
    zIndex: zIndex + 5,
    image: new Circle({
      radius: small ? 2.5 : 5,
      fill: new Fill({ color: zIndex ? color : "#fffbea" }),
      stroke: new Stroke({ color: "#203746", width: small ? 1.1 : 1.75 }),
      declutterMode: "none",
    }),
  });
  return { shape, dot };
}

const blank = gameStyle("#fff8cb09", "#fffbe5e3", 0);
const distant = gameStyle("#fff8cb09", "#fffbe5e3", 0, true);
const found = gameStyle(regionColors.found, "#fffbe5", 1);
const revealed = gameStyle(regionColors.revealed, "#fffbe5", 2);
const highlight = gameStyle(regionColors.active, "#fffbe5", 3);

export function gameStyles(
  guessed: Set<string>,
  assisted: Set<string>,
  active: GameRegion | null,
) {
  return (item: FeatureLike, resolution: number) => {
    const region: GameRegion = item.get("region");
    const geometry = item.getGeometry()!;
    const marker = geometry instanceof Point;
    const known = guessed.has(region.id) || assisted.has(region.id);
    const style =
      region === active
        ? highlight
        : guessed.has(region.id)
          ? found
          : known
            ? revealed
            : resolution > 24000
              ? distant
              : blank;
    const symbol = marker ? style.dot : style.shape;
    if (!known || (region.marker && !marker)) return symbol;

    // A single label on the widest island instead of one per polygon.
    const label =
      geometry instanceof MultiPolygon
        ? geometry
            .getInteriorPoints()
            .getPoints()
            .sort((a, b) => b.getCoordinates()[2] - a.getCoordinates()[2])[0]
        : undefined;
    return [
      symbol,
      new Style({
        geometry: label,
        zIndex: 10,
        text: new Text({
          text: region.name,
          font: "650 13px Manrope, sans-serif",
          offsetY: marker ? -16 : 0,
          fill: new Fill({ color: "#173e47" }),
          stroke: new Stroke({ color: "#ffffffec", width: 3 }),
          padding: [2, 4, 2, 4],
        }),
      }),
    ];
  };
}
