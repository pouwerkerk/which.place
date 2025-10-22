import { CountryMeta } from "../types";
import worldCountries from "world-countries";

const COUNTRY_META_BY_ISO_N3: Map<string, CountryMeta> = new Map(
  worldCountries
    .filter(
      (entry: any) => typeof entry.ccn3 === "string" && entry.ccn3.length > 0
    )
    .map((entry: any) => [
      entry.ccn3.padStart(3, "0"),
      {
        continent: typeof entry.region === "string" ? entry.region : null,
        subregion: typeof entry.subregion === "string" ? entry.subregion : null,
        commonName:
          typeof entry.name?.common === "string" ? entry.name.common : null,
        officialName:
          typeof entry.name?.official === "string" ? entry.name.official : null,
        altSpellings: Array.isArray(entry.altSpellings)
          ? entry.altSpellings.filter(
              (value: unknown): value is string =>
                typeof value === "string" && value.trim().length > 0
            )
          : [],
      } satisfies CountryMeta,
    ])
);

export default COUNTRY_META_BY_ISO_N3;
