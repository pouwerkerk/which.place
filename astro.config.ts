import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";
import preloadGameCode from "./scripts/preload.mjs";
import { analyticsConfig, gameData, hardFlags } from "./vite.config";

// Static files only, so any host that serves a directory can publish dist.
export default defineConfig({
  site: "https://which.place",
  trailingSlash: "always",
  // GitHub Pages can skip directories that start with an underscore.
  build: { assets: "assets" },
  devToolbar: { enabled: false },
  integrations: [react(), preloadGameCode()],
  vite: {
    plugins: [tailwindcss(), hardFlags],
    define: {
      ...gameData,
      __POSTHOG__: JSON.stringify(analyticsConfig("production")),
    },
  },
});
