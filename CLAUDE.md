# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

which.place is an interactive geography memory game rendered on a 3D globe using React and WebGL. Players race against a timer to name regions (US states, world countries, or countries by continent) by typing their names into an input field.

## Development Commands

```bash
# Install dependencies
npm install

# Start development server (Vite will print local URL)
npm run dev

# Build for production (runs TypeScript compiler + Vite build)
npm run build

# Preview production build locally
npm run preview
```

## Architecture

### Core Technologies
- **React 18** with TypeScript in strict mode
- **Vite** for bundling and dev server
- **react-globe.gl** (Three.js wrapper) for 3D globe rendering
- **TopoJSON** data format for compact geographic boundaries
- **world-atlas** and **us-atlas** for map data

### Application Structure

**Single-Page Application**: All game logic lives in `src/App.tsx` (~1150 lines). There are no separate components—the entire UI, state management, and globe interactions are in one file.

**Entry Point**: `src/main.tsx` renders `<App />` into `#root` in `index.html`.

**Game Modes**: Defined as a `GAME_MODES` array in App.tsx (line 224), each mode specifies:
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
const topoModule = await import("world-atlas/countries-110m.json?json");
const topology = topoModule.default as Topology;
const collection = topoFeature(topology, topology.objects["countries"]);
```

This keeps the initial bundle small. The `?json` suffix tells Vite to handle the import correctly.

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
