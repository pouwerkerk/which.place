import type { Feature, FeatureCollection, GeoJsonProperties, MultiPolygon, Polygon } from "geojson";

export type SupportedGeometry = Polygon | MultiPolygon;

export type RegionProperties = GeoJsonProperties & {
  __regionId: string;
  __displayName: string;
  __continent?: string | null;
  __subregion?: string | null;
  __optional?: boolean;
};

export type GameRegion = {
  id: string;
  name: string;
  feature: Feature<SupportedGeometry, RegionProperties>;
  matchers: string[];
};

export type GameMode = {
  id: string;
  label: string;
  instructions: string;
  initialView: { lat: number; lng: number; altitude: number };
  revealNoun: string;
  loadData: () => Promise<FeatureCollection<SupportedGeometry>>;
  aliasProvider?: (feature: Feature<SupportedGeometry>) => string[];
  regionFilter?: (region: GameRegion) => boolean;
  optionalRegionIds?: string[];
  optionalRegionNames?: string[];
};

export type CountryMeta = {
  continent: string | null;
  subregion: string | null;
  commonName: string | null;
  officialName: string | null;
  altSpellings: string[];
};
