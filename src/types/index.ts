import type { MultiPolygon, Polygon } from "geojson";

export type SupportedGeometry = Polygon | MultiPolygon;
export type View = { lat: number; lng: number; altitude: number };

export type Place = {
  id: string;
  name: string;
  aliases: string[];
  optional: boolean;
};

export type GameRegion = Place & {
  center?: { lat: number; lng: number };
  geometry?: SupportedGeometry;
  marker?: { lat: number; lng: number };
  continent?: string;
  bonusReason?: string;
};

type Quiz = {
  id: string;
  slug: string;
  label: string;
  revealNoun: "states" | "countries" | "provinces";
  continent?: string;
  loadData: () => Promise<GameRegion[]>;
};

export type GeographicMode = Quiz & {
  listOnly?: false;
  initialView: View;
  flatBounds: [west: number, south: number, east: number, north: number];
};
export type GameMode = GeographicMode | (Quiz & { listOnly: true });
export type MapView = "globe" | "flat";
export type QuizView = MapView | "list";

export type SpherePose = View & { focal: number; centerY: number };
export type Projection = {
  sphere?: () => SpherePose;
  bend?: (
    view: MapView,
    pose: SpherePose,
    stage: HTMLElement,
    done: () => void,
  ) => () => void;
};

export type MapProps = {
  projection: Projection;
  active: GameRegion | null;
  mode: GeographicMode;
  areaRegions: GameRegion[] | null;
  regions: GameRegion[];
  onDrawn: (regions: GameRegion[]) => void;
  guessed: Set<string>;
  assisted: Set<string>;
  focus: { region: GameRegion | null };
  onFocus: (region: GameRegion | null) => void;
  onReveal: (region: GameRegion) => void;
};
