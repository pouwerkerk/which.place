# which.place

Interactive geography memory game rendered on a 3D globe.

## Getting started

```bash
npm install
npm run dev
```

The development server (Vite) will print a local URL. Open it in the browser to play.

## Game modes

- **USA · 50 States** – guess every state (postal abbreviations accepted).
- **World · Countries** – name every sovereign country. ISO codes work too.

Each correct answer highlights the region, updates your checklist, and bumps the polygon altitude so it pops off the globe. Pause, resume, or reset the built-in timer at any point.

## Data sources

- [US 50 States GeoJSON](https://github.com/PublicaMundi/MappingAPI) (CC0)
- [Natural Earth Admin 0 Countries](https://github.com/datasets/geo-countries) (public domain)

Both datasets have been simplified for quick loading and live under `public/`.

## Next steps

- Add more difficulty settings (territories, capitals, rivers, etc.).
- Persist best times per mode in `localStorage`.
- Support multiplayer or head-to-head races over WebRTC/WebSockets.
