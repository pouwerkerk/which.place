import { GameMode, GameRegion, SupportedGeometry } from "./types";
import { Feature } from "geojson";

import loadUsStates from "./loaders/us-states";
import loadWorldCountries from "./loaders/world-countries";

import COUNTRY_META_BY_ISO_N3 from "./utils/country-meta-by-iso-n3";
import COUNTRY_ALIASES from "./utils/country-aliases";

const CONTINENT_FILTERS: Record<string, (region: GameRegion) => boolean> = {
  Africa: (region) => region.feature.properties?.__continent === "Africa",
  Asia: (region) => region.feature.properties?.__continent === "Asia",
  Europe: (region) => region.feature.properties?.__continent === "Europe",
  "North America": (region) => {
    const continent = region.feature.properties?.__continent;
    const subregion = region.feature.properties?.__subregion ?? "";
    if (continent !== "Americas") {
      return false;
    }
    return [
      "North America",
      "Northern America",
      "Caribbean",
      "Central America",
    ].includes(subregion);
  },
  "South America": (region) =>
    region.feature.properties?.__continent === "Americas" &&
    region.feature.properties?.__subregion === "South America",
  Oceania: (region) => region.feature.properties?.__continent === "Oceania",
};

const worldAliasProvider = (feature: Feature<SupportedGeometry>) => {
  const aliases = new Set<string>();
  const rawId =
    (typeof feature.id === "string" && feature.id) ||
    (typeof feature.properties?.__regionId === "string"
      ? feature.properties?.__regionId
      : "");
  const isoN3 = rawId.padStart(3, "0");
  const meta = COUNTRY_META_BY_ISO_N3.get(isoN3);
  const configuredAliases = COUNTRY_ALIASES[isoN3] ?? [];

  const addAlias = (value: string | null | undefined) => {
    if (typeof value === "string" && value.trim().length > 0) {
      aliases.add(value);
    }
  };

  addAlias(meta?.commonName);
  addAlias(meta?.officialName);
  configuredAliases.forEach(addAlias);

  return Array.from(aliases);
};

const STATE_ALIASES: Record<string, string[]> = {
  "District of Columbia": [
    "Washington DC",
    "Washington D.C.",
    "Washington, D.C.",
  ],
};

const GAME_MODES: GameMode[] = [
  {
    id: "usa-states",
    label: "USA · 50 States",
    instructions: "Type each state name before time runs out.",
    initialView: { lat: 38, lng: -96, altitude: 2.8 },
    revealNoun: "states",
    loadData: loadUsStates,
    aliasProvider: (feature) => {
      const name = String(feature.properties?.name ?? "");
      return STATE_ALIASES[name] ?? [];
    },
    optionalRegionIds: ["72"],
    optionalRegionNames: [
      "American Samoa",
      "Commonwealth of the Northern Mariana Islands",
      "District of Columbia",
      "Guam",
      "Puerto Rico",
      "United States Virgin Islands",
    ],
  },
  {
    id: "world-countries",
    label: "World · Countries",
    instructions: "Name every country on the globe. Full names only!",
    initialView: { lat: 10, lng: 15, altitude: 2.9 },
    revealNoun: "countries",
    loadData: loadWorldCountries,
    aliasProvider: worldAliasProvider,
    optionalRegionIds: ["275"],
    optionalRegionNames: ["Palestine"],
  },
  {
    id: "continent-africa",
    label: "Africa · Countries",
    instructions: "Race through every African nation.",
    initialView: { lat: 7, lng: 21, altitude: 2.7 },
    revealNoun: "countries",
    loadData: loadWorldCountries,
    aliasProvider: worldAliasProvider,
    regionFilter: CONTINENT_FILTERS["Africa"],
  },
  {
    id: "continent-asia",
    label: "Asia · Countries",
    instructions: "How fast can you cover Asia?",
    initialView: { lat: 29, lng: 95, altitude: 2.8 },
    revealNoun: "countries",
    loadData: loadWorldCountries,
    aliasProvider: worldAliasProvider,
    regionFilter: CONTINENT_FILTERS["Asia"],
    optionalRegionIds: ["275"],
    optionalRegionNames: ["Palestine"],
  },
  {
    id: "continent-europe",
    label: "Europe · Countries",
    instructions: "Name every country in Europe.",
    initialView: { lat: 54, lng: 15, altitude: 3 },
    revealNoun: "countries",
    loadData: loadWorldCountries,
    aliasProvider: worldAliasProvider,
    regionFilter: CONTINENT_FILTERS["Europe"],
  },
  {
    id: "continent-north-america",
    label: "North America · Countries",
    instructions: "From Canada to the Caribbean, list them all.",
    initialView: { lat: 30, lng: -90, altitude: 2.7 },
    revealNoun: "countries",
    loadData: loadWorldCountries,
    aliasProvider: worldAliasProvider,
    regionFilter: CONTINENT_FILTERS["North America"],
  },
  {
    id: "continent-south-america",
    label: "South America · Countries",
    instructions: "Conquer every country in South America.",
    initialView: { lat: -15, lng: -60, altitude: 2.7 },
    revealNoun: "countries",
    loadData: loadWorldCountries,
    aliasProvider: worldAliasProvider,
    regionFilter: CONTINENT_FILTERS["South America"],
    optionalRegionNames: ["Falkland Is."],
  },
  {
    id: "continent-oceania",
    label: "Oceania · Countries",
    instructions: "Island-hop through Oceania's nations.",
    initialView: { lat: -20, lng: 140, altitude: 2.9 },
    revealNoun: "countries",
    loadData: loadWorldCountries,
    aliasProvider: worldAliasProvider,
    regionFilter: CONTINENT_FILTERS["Oceania"],
  },
];

export default GAME_MODES;
