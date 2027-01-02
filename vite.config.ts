import { defineConfig, loadEnv } from "vite";
import tailwindcss from "@tailwindcss/vite";

import { flagAspect, flagName } from "@johnmorrisdotca/hata/names";
import { prepareHardFlags } from "./scripts/hard-flags.ts";
import countries from "world-countries";
import {
  countryCapitals,
  states,
  provincesAndTerritories,
} from "./scripts/capitals.ts";

const roster = countries
  .filter((c) => (c.ccn3 || c.cca3 === "UNK") && c.cca3 !== "ATA")
  .map(
    ({
      cca2,
      ccn3,
      name,
      capital,
      region,
      subregion,
      area,
      latlng,
      unMember,
    }) => ({
      cca2,
      ccn3: ccn3 || "XK",
      capital: countryCapitals[cca2] ?? capital,
      region,
      subregion,
      area,
      latlng,
      unMember,
      name: { common: name.common, official: name.official },
    }),
  );

const subdivisions = [
  ...codes("US", states),
  ...codes("CA", provincesAndTerritories),
];

function codes(country: string, regions: Record<string, string>) {
  return Object.entries(regions).map(([region, capital]) => {
    const id = country + "-" + region;
    return { id, name: flagName(id), capital };
  });
}

const flagCodes = [
  "US-DC",
  ...roster.map((c) => c.cca2),
  ...subdivisions.map((s) => s.id),
];
const flagAspects = Object.fromEntries(
  flagCodes.map((id) => [id, id === "OM" ? 7 / 4 : flagAspect(id)]),
);

// Astro asks for the Vite configuration several times during one build.
let prepared: ReturnType<typeof prepareHardFlags> | undefined;
export const hardFlags = {
  name: "hard-flags",
  async config() {
    prepared ??= prepareHardFlags(
      roster.filter((c) => c.unMember).map((c) => c.cca2),
      subdivisions.map((s) => s.id).filter((id) => id.startsWith("US-")),
    );
    return { define: await prepared };
  },
};

export const gameData = {
  __FLAG_ASPECTS__: JSON.stringify(flagAspects),
  __COUNTRIES__: JSON.stringify(roster),
  __SUBDIVISIONS__: JSON.stringify(subdivisions),
};

// Only a public project token can enter the browser bundle. A fork has no
// analytics configuration unless its owner supplies all three settings.
export function analyticsConfig(mode: string) {
  const env = loadEnv(mode, ".", ["POSTHOG_", "ANALYTICS_ORIGIN"]);
  const token = env.POSTHOG_PROJECT_TOKEN;
  const region = env.POSTHOG_REGION;
  const origin = env.ANALYTICS_ORIGIN;
  return token &&
    /^phc_[a-zA-Z0-9_-]+$/.test(token) &&
    (region === "us" || region === "eu") &&
    origin?.startsWith("https://")
    ? { token, region, origin }
    : null;
}

// The website is built by Astro, which reads the definitions above from
// astro.config.ts. This file serves the offline edition and the data tests.
export default defineConfig({
  define: { ...gameData, __POSTHOG__: "null" },
  plugins: [tailwindcss(), hardFlags],
});
