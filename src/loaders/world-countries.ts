import type { GameRegion } from "../types";
import COUNTRY_ALIASES from "../utils/country-aliases";
import { regionsFromTopology } from "./topology";
import type { Country } from "world-countries";

// Only these fields are bundled by Vite. The roster is independent of map scale.
declare const __COUNTRIES__: (Pick<
  Country,
  "ccn3" | "region" | "subregion" | "area" | "latlng" | "unMember"
> & { name: { common: string; official: string } })[];

export default async function loadWorldCountries(): Promise<GameRegion[]> {
  const { default: atlas } = await import(
    "world-atlas/countries-50m.json?json"
  );
  const features = regionsFromTopology(atlas, "countries");
  const byId = new Map<string, (typeof features)[number]>();
  for (const feature of features) {
    // Natural Earth has unnumbered shapes and two records for Australia.
    // Never use an array position as a country code.
    const id = feature.properties?.name === "Kosovo" ? "XK" : feature.id;
    if (id && !byId.has(String(id))) byId.set(String(id), feature);
  }

  return __COUNTRIES__.map((country) => {
    const {
      ccn3: id,
      name,
      region,
      subregion,
      latlng: [lat, lng],
    } = country;
    const feature = byId.get(id);
    const continent =
      region === "Americas"
        ? subregion === "South America"
          ? "South America"
          : "North America"
        : region;
    return {
      id,
      name: name.common,
      geometry: feature?.geometry,
      continent,
      optional: !country.unMember,
      marker: !feature || country.area < 1000 ? { lat, lng } : undefined,
      aliases: [
        name.official,
        feature?.properties?.name,
        ...(COUNTRY_ALIASES[id] ?? []),
      ].filter(Boolean),
    };
  });
}
