import type { MultiPolygon, Polygon } from "geojson";

export type SupportedGeometry = Polygon | MultiPolygon;
export type View = { lat: number; lng: number; altitude: number };

export type GameRegion = {
  id: string;
  name: string;
  aliases: string[];
  optional: boolean;
  geometry?: SupportedGeometry;
  marker?: { lat: number; lng: number };
  continent?: string;
};

export type GameMode = {
  id: string;
  label: string;
  initialView: View;
  revealNoun: "states" | "countries";
  continent?: string;
  loadData: () => Promise<GameRegion[]>;
};
