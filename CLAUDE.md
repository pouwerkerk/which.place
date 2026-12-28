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

**Pages**: `src/pages/` holds `index.astro`, `maps/[slug].astro`, `flags/[slug].astro`, `404.astro`, `sitemap.xml.ts` and `robots.txt.ts`. `src/layouts/page.astro` writes the metadata and `src/components/intro.astro` the static content shown before the game starts. Routes, titles and descriptions come from `src/site.ts`, which reads `src/game-modes.ts` and `src/flags/modes.ts`. Add a game there, not in the pages. `metadata()` in `src/site.ts` is the one source for a page's title, description, canonical URL, sharing tags and JSON-LD: `page.astro` writes it into the HTML and the shell rewrites the head from it on client-side navigation, so change metadata there and nowhere else. The home page at `/` is a page of its own: `home()` in `src/site.ts` is a map route marked `home`, whose map is chosen in the browser (the map played last, else the one `src/local-map.ts` gives for the time zone). Its HTML and metadata describe the site, not that map, and `src/components/welcome.tsx` shows the same heading with a few links until the first answer. Browser tests set a time zone (`zone` in `tests/expected-pages.mjs`) so the home page opens the US States map.

**Slugs and ids**: each mode and flag scope has an `id` and a `slug`. The slug is the public address. The id is saved in players' run history in localStorage and must never change.

**Routing**: `src/shell.tsx` is the root React component on every game page. It owns the address bar (`pushState` between games, `replaceState` for the `mode`, `style` and `view` query settings), the page title, page-view analytics, and hands Back/Forward requests, and links in the footer's About panel, to the game as `pending` so a round in progress can confirm first. The About panel (`src/components/site-footer.tsx`) keeps the page's description and links to every quiz in the DOM after the static intro is removed. `src/maps-page.tsx` and `src/flags-page.tsx` are the two islands: each imports its own game and lazy-loads the other. Keep it that way so flag pages never download Three.js and map pages never download flags; `tests/pages.mjs` checks this.

**Games**: the map game is `src/map-game.tsx`, the flag game `src/flags/flags.tsx`. Both read `window` and `localStorage` freely because they never render on the server. Code imported by `.astro` files (`src/site.ts`, `src/components/top-overlay.tsx`) must not touch `window` at module scope.

**Offline edition**: `scripts/offline.mjs` builds `src/offline.tsx` into one HTML file. It sets `routing.hash` so routes live in the URL fragment.

**Game Modes**: Defined as a `GAME_MODES` array in `src/game-modes.ts`, each mode specifies:
- `loadData()`: async function that imports TopoJSON and converts to GeoJSON via `topojson-client`
- `aliasProvider()`: function to generate alternate acceptable spellings
- `regionFilter()`: optional filter to subset data (used for continent modes)
- `initialView`: camera position (lat/lng/altitude)
- `optionalRegionIds`/`optionalRegionNames`: regions that count as bonus if guessed but aren't required

**State Management**:
- All state is React hooks (`useState`, `useEffect`, `useMemo`, `useCallback`)
- Key state variables:
  - `regions`: array of `GameRegion` objects with `id`, `name`, `feature` (GeoJSON), and `matchers` (normalized search strings)
  - `guessedIds`: Set of region IDs that have been correctly guessed
  - `isRunning`: whether the stopwatch is active
  - `revealed`: whether "reveal missed regions" has been triggered

**User Input Flow**:
1. User types region name → `handleGuessChange()`
2. Input is normalized (NFD Unicode, lowercase, alphanumeric only) via `normalizeName()`
3. System checks if normalized input matches any `matchers` in `regions` array
4. If match found and not already guessed, region is marked correct, added to `guessedIds`, and polygon altitude increases on globe

**Aliases & Metadata**:
- `COUNTRY_ALIASES` (line 86): hardcoded alternate names for specific countries (e.g., "UK" → "United Kingdom")
- `STATE_ALIASES` (line 174): hardcoded state variations (e.g., "Washington DC" → "District of Columbia")
- `COUNTRY_META_BY_ISO_N3` (line 103): Map built from `world-countries` npm package, keyed by ISO 3166-1 numeric code, used for continent/subregion tagging

**Globe Interaction**:
- Left-click polygon → focuses camera on that region (`focusRegion()` calculates bounding box and required altitude)
- Right-click polygon → opens modal to reveal answer (adds to guessed list and focuses camera)
- Ctrl/Cmd+Click → treated as right-click

**Polygon Rendering**:
- Color: gray if unguessed, green if guessed, yellow if temporarily highlighted
- Altitude: 0.01 (base), 0.03 (guessed), 0.05 (highlighted)
- Label: only shown for guessed regions

**Debug Mode**: Add `?debug=true` to URL. Enables checkboxes in region lists to manually toggle guessed status (line 368, 641-657, 1014-1021).

## Data Loading Pattern

TopoJSON files are imported dynamically:
```typescript
const topoModule = await import("world-atlas/countries-50m.json");
const topology = topoModule.default as Topology;
const collection = topoFeature(topology, topology.objects["countries"]);
```

This keeps the initial bundle small. `src/atlas.d.ts` declares the type of each atlas so TypeScript does not infer it from megabytes of JSON.

## Normalization & Matching

All user input and region names are normalized via `normalizeName()` (line 322):
1. NFD Unicode normalization (separates accents from base characters)
2. Remove combining diacritical marks (`\u0300-\u036f`)
3. Lowercase
4. Strip non-alphanumeric characters

This allows "Côte d'Ivoire" to match "cote divoire", "São Tomé" to match "sao tome", etc.

## Camera & Focus Logic

`focusRegion()` (line 659-763):
- Computes bounding box of polygon coordinates
- Uses haversine-based angular distance to find farthest point from centroid
- Calculates required camera altitude to fit region within 80% of viewport (accounting for FOV)
- Animates camera via `globeRef.current.pointOfView()`
- Temporarily highlights region by adding entry to `highlightMap` with expiry timestamp

## Styling

All styles are in `src/App.css` and `src/index.css`. The layout uses CSS flexbox with fixed overlays positioned on top of the globe container. The globe itself uses a ResizeObserver to respond to container size changes.

## TypeScript Configuration

- `strict: true` in `tsconfig.json`
- `noEmit: true` (type-checking only, Vite handles transpilation)
- GeoJSON types from `@types/geojson`
- TopoJSON types from `@types/topojson-client` and `@types/topojson-specification`
