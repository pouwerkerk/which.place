# which.place

Interactive geography memory game rendered on a 3D globe.

## Getting started

```bash
npm install
npm run dev
```

The development server (Vite) will print a local URL. Open it in the browser to play.

## Game modes

- **USA · 50 States** – guess every state by its full name (District of Columbia counts).
- **World · Countries** – name every sovereign country using its full, common name.

Each correct answer highlights the region, updates your checklist, and bumps the polygon altitude so it pops off the globe. Pause, resume, or reset the built-in timer at any point.

## Data sources

- [US Atlas · States 10m (TopoJSON)](https://github.com/topojson/us-atlas) (public domain)
- [Natural Earth Admin 0 Countries](https://www.naturalearthdata.com/) via [world-atlas (TopoJSON)](https://github.com/topojson/world-atlas) (public domain)

Both datasets stream in as compact TopoJSON bundles and are converted to GeoJSON polygons on the fly, keeping the initial page load snappy.

## Next steps

- Add more difficulty settings (territories, capitals, rivers, etc.).
- Persist best times per mode in `localStorage`.
- Support multiplayer or head-to-head races over WebRTC/WebSockets.
- Right click to guess the region
- Switch to annotated region IDs
- Add canadian provinces
- improve styles to look better in 3D
- hints: in full world mode, say how many in each continent are missing; as extra hint maybe zoom to missing regions.
- Africa: Add Cape Verde, Mauritius, São Tomé and Principe, Seychelles, fix eSwatini, The Gambia, Republic of the Congo; Western Sahara should be optional
- Review aliases (UK, USA, DRC, for example); if an accent is used, is that OK?
- Shake text box if a country is already in the list (or perhaps in a different continent)
- It should minify and use best bundle practices. Perhaps it can also only load the region polygons if that specific mode is activated.
- Use react-router to key off game mode in the URL.
