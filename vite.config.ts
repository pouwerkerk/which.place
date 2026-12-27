import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

import countries from "world-countries";

const roster = countries
  .filter((c) => (c.ccn3 || c.cca3 === "UNK") && c.cca3 !== "ATA")
  .map(({ cca2, ccn3, name, region, subregion, area, latlng, unMember }) => ({
    cca2,
    ccn3: ccn3 || "XK",
    region,
    subregion,
    area,
    latlng,
    unMember,
    name: { common: name.common, official: name.official },
  }));

export default defineConfig({
  define: { __COUNTRIES__: JSON.stringify(roster) },
  plugins: [react(), tailwindcss()],
});
