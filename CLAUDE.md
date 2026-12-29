# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Which Place is a geography memory game. Players name places on a globe, a flat map or an alphabetical list, or identify flags. Canada’s provinces and territories use the list and flag quizzes. See [Contributing](CONTRIBUTING.md) for setup and verification.

## Development Commands

```bash
# Install dependencies
npm ci

# Start the Astro development server
npm run dev

# Check tests with TypeScript and the site and scripts with Astro
npm run check

# Run the checks and build the static site into dist
npm run build

# Serve the production build locally
npm run preview

# Tests: data, built HTML, browser, analytics, offline file
npm test
npm run test:browser      # builds, then runs tests/pages.ts and tests/browser.ts
npm run test:analytics
npm run test:offline
```

Astro loads SVGO as an ES module. The npm overrides for SVGO 4.1.0 pin its
CSS selector dependencies to patched major versions outside its declared ranges.
When updating SVGO, check whether the overrides can be removed and rerun
`npm audit`, the browser tests and the offline tests.

## Architecture

### Core Technologies
- **Astro** with static output generates one HTML page per game
- **React 19** with TypeScript in strict mode for the games, mounted as `client:only` islands
- **Vite** for bundling. Astro imports the shared game data and plugins from `vite.config.ts`. The offline build and data tests use its default export.
- **Tailwind CSS** through `@tailwindcss/vite`
- **react-globe.gl** (Three.js wrapper) for the globe and **OpenLayers** for the flat map
- **TopoJSON** data from **world-atlas** and **us-atlas**

### Application structure

| Area | Entry points and responsibilities |
| --- | --- |
| Games | `src/games/maps/map-game.tsx` and `src/games/flags/flag-game.tsx` compose the screens. The adjacent `use-map-game.ts` and `use-flag-game.ts` hooks coordinate actions and effects. |
| Shared play | `src/games/shared/` holds the round lifecycle, answer normalization, scoring and run history. `src/components/` holds reusable UI. |
| Navigation | `src/navigation/shell.tsx` owns browser history, metadata updates and page views. `use-game-dialog.ts` coordinates confirmations for both games. |
| Rendering | `src/rendering/map-stage.tsx` switches between `globe/` and `flat/`. Keep renderer entry paths in sync with `scripts/preload.ts`. |
| Analytics | `src/analytics/` owns event capture, privacy signals and the sharing control. Check changes with `npm run test:analytics`. |

### Pages and routing

- Astro generates the home page, map and flag routes, 404 page, sitemap and robots file from `src/pages/`. Add games in `src/games/maps/modes.ts` or `src/games/flags/modes.ts`. The slug is the public address. Keep IDs stable because saved runs use them.
- `metadata()` in `src/navigation/site.ts` supplies titles, descriptions, canonicals, sharing tags and JSON-LD for both `src/layouts/page.astro` and client navigation. Everything imported by Astro at build time must be safe to load without `window`.
- The home route uses the last map played, then the time zone fallback in `src/navigation/local-map.ts`. Keep home metadata about the site. The welcome disappears when play begins. Browser tests use `zone` in `tests/expected-pages.ts` to open US States.
- `src/components/intro.astro` shows static content before React mounts. The footer’s About panel keeps the page description and game links in the DOM during play.
- `src/maps-page.tsx` and `src/flags-page.tsx` each import their own game and lazy-load the other. `tests/pages.ts` checks that flag pages skip map renderers and map pages skip flag assets.
- The shell uses `pushState` for new games and `replaceState` for settings. Back, Forward and About links go through the active game before the shell commits a route. `scripts/offline.ts` bundles `src/offline.tsx` as a single HTML file with hash routing.

### Game state

See [State machines](docs/state-machines.md) for event sequences, owners and regression tests.

- `transitionRound` handles the shared clock and result. `useRound` handles scoring, history and analytics. Call finish with the updated progress or board.
- `transitionProgress` handles map guesses, hints and reveals. `transitionTurn` handles flag answers, skips and advancement. Keep these functions pure.
- `GAME_MODES` in `src/games/maps/modes.ts` specifies the loader, optional continent, initial view and flat bounds. Loaders in `src/loaders/` supply aliases and optional places. Debug mode (`?debug=true`) lets you toggle places from the progress list.
- `src/games/shared/normalize.ts` handles spelling for both games. `indexAnswers` in `src/games/maps/answers.ts` handles continuation. Exact map matches count immediately, including names that start longer names.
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
