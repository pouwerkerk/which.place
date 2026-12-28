# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

which.place is a geography memory game with map quizzes on a 3D globe or flat map and flag quizzes. Players name regions (US states, world countries, or countries by continent) or identify flags, timed or in practice.

## Development Commands

```bash
# Install dependencies
npm install

# Start the Astro development server
npm run dev

# Type-check (astro check) and build the static site into dist
npm run build

# Serve the production build locally
npm run preview

# Tests: data, built HTML, browser, analytics, offline file
npm test
npm run test:browser      # builds, then runs tests/pages.mjs and tests/browser.mjs
npm run test:analytics
npm run test:offline
```

## Architecture

### Core Technologies
- **Astro** with static output generates one HTML page per game
- **React 18** with TypeScript in strict mode for the games, mounted as `client:only` islands
- **Vite** (through Astro) for bundling; `vite.config.ts` serves only the offline build and data tests
- **Tailwind CSS** through `@tailwindcss/vite`
- **react-globe.gl** (Three.js wrapper) for the globe and **OpenLayers** for the flat map
- **TopoJSON** data from **world-atlas** and **us-atlas**

### Application Structure

**Pages**: `src/pages/` holds `index.astro`, `maps/[slug].astro`, `flags/[slug].astro`, `404.astro`, `sitemap.xml.ts` and `robots.txt.ts`. `src/layouts/page.astro` writes the metadata and `src/components/intro.astro` the static content shown before the game starts. Routes, titles and descriptions come from `src/navigation/site.ts`, which reads `src/games/maps/modes.ts` and `src/games/flags/modes.ts`. Add a game there, not in the pages. `metadata()` in `src/navigation/site.ts` is the one source for a page's title, description, canonical URL, sharing tags and JSON-LD: `page.astro` writes it into the HTML and the shell rewrites the head from it on client-side navigation, so change metadata there and nowhere else. The home page at `/` is a page of its own: `home()` in `src/navigation/site.ts` is a map route marked `home`, whose map is chosen in the browser (the map played last, else the one `src/navigation/local-map.ts` gives for the time zone). Its HTML and metadata describe the site, not that map, and `src/games/maps/welcome.tsx` shows the same heading with a few links until the first answer. Browser tests set a time zone (`zone` in `tests/expected-pages.mjs`) so the home page opens the US States map.

**Slugs and ids**: each mode and flag scope has an `id` and a `slug`. The slug is the public address. The id is saved in players' run history in localStorage and must never change.

**Routing**: `src/navigation/shell.tsx` is the root React component on every game page. It owns the address bar (`pushState` between games, `replaceState` for the `mode`, `style` and `view` query settings), the page title, page-view analytics, and hands Back/Forward requests, and links in the footer's About panel, to the game as `pending` so a round in progress can confirm first. The About panel (`src/components/site-footer.tsx`) keeps the page's description and links to every quiz in the DOM after the static intro is removed. `src/maps-page.tsx` and `src/flags-page.tsx` are the two islands: each imports its own game and lazy-loads the other. Keep it that way so flag pages never download Three.js and map pages never download flags; `tests/pages.mjs` checks this.

**Games**: the map game is `src/games/maps/map-game.tsx`, the flag game `src/games/flags/flag-game.tsx`. Both read `window` and `localStorage` freely because they never render on the server. Code imported by `.astro` files (`src/navigation/site.ts`, `src/games/maps/top-overlay.tsx`) must not touch `window` at module scope.

**Offline edition**: `scripts/offline.mjs` builds `src/offline.tsx` into one HTML file. It sets `routing.hash` so routes live in the URL fragment.

### Game state

See [State machines](docs/state-machines.md) for event sequences, owners and regression tests.

- `transitionRound` handles the shared clock and result. `useRound` handles scoring, history and analytics. Call finish with the updated progress or board.
- `transitionProgress` handles map guesses, hints and reveals. `transitionTurn` handles flag answers, skips and advancement. Keep these functions pure.
- `GAME_MODES` in `src/games/maps/modes.ts` specifies the loader, optional continent, initial view and flat bounds. Loaders in `src/loaders/` supply aliases and optional places. Debug mode (`?debug=true`) lets you toggle places from the progress list.
- `normalize` and `indexAnswers` in `src/games/maps/answers.ts` handle spelling and continuation. Exact map matches count immediately, including names that start longer names.
- Map focus and rendering are independent of scoring. See `src/rendering/globe/focus.ts`, `src/rendering/globe/use-camera.ts` and `src/rendering/flat/camera.ts` for framing and camera motion.

## Data Loading Pattern

TopoJSON files are imported dynamically:
```typescript
const topoModule = await import("world-atlas/countries-50m.json");
const topology = topoModule.default as Topology;
const collection = topoFeature(topology, topology.objects["countries"]);
```

This keeps the initial bundle small. `src/atlas.d.ts` declares the type of each atlas so TypeScript does not infer it from megabytes of JSON.

## Styling

Shared styles are in `src/App.css` and `src/index.css`. The layout uses CSS flexbox with fixed overlays positioned on top of the globe container. The globe itself uses a ResizeObserver to respond to container size changes.

## TypeScript Configuration

- `strict: true` in `tsconfig.json`
- `noEmit: true` (type-checking only, Vite handles transpilation)
- GeoJSON types from `@types/geojson`
- TopoJSON types from `@types/topojson-client` and `@types/topojson-specification`
