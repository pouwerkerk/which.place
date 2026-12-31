import type { GameRegion } from "../types";
import COUNTRY_ALIASES from "./country-aliases";
import { regionsFromTopology } from "./topology";
import type { Country } from "world-countries";

// Only these fields are bundled by Vite. The roster is independent of map scale.
declare const __COUNTRIES__: (Pick<
  Country,
  | "capital"
  | "cca2"
  | "ccn3"
  | "region"
  | "subregion"
  | "area"
  | "latlng"
  | "unMember"
> & { name: { common: string; official: string } })[];

// Bonuses range from territories to disputed states. State the scoring rule
// without describing the status of any one place.
const bonusReason =
  "Country quizzes only require UN member states and Vatican City. Everywhere else is a bonus.";

export default async function loadWorldCountries(): Promise<GameRegion[]> {
  const { default: atlas } = await import("world-atlas/countries-50m.json");
  const features = regionsFromTopology(atlas, "countries");
  const byId = new Map<string, (typeof features)[number]>();
  for (const feature of features) {
    // Natural Earth has unnumbered shapes and two records for Australia.
    // Never use an array position as a country code.
    const id = feature.properties?.name === "Kosovo" ? "XK" : feature.id;
    if (id && !byId.has(String(id))) byId.set(String(id), feature);
  }

  return countryRoster.map((country) => {
    const feature = byId.get(country.id);
    return {
      ...country,
      bonusReason: country.optional ? bonusReason : undefined,
      geometry: feature?.geometry,
      marker: !feature || country.area < 1000 ? country.center : undefined,
      aliases: feature?.properties?.name
        ? [...country.aliases, feature.properties.name]
        : country.aliases,
    };
  });
}

// Flags need the same names and continent boundaries without loading polygons.
export const countryData = __COUNTRIES__;
export const countryRoster = countryData.map((country) => {
  const {
    ccn3: id,
    cca2,
    name,
    region,
    subregion,
    latlng: [lat, lng],
  } = country;
  return {
    id,
    cca2,
    name: name.common,
    capital: country.capital,
    area: country.area,
    center: { lat, lng },
    continent:
      region === "Americas"
        ? subregion === "South America"
          ? "South America"
          : "North America"
        : region,
    optional: !country.unMember,
    aliases: [name.official, ...(COUNTRY_ALIASES[id] ?? [])],
  };
});
