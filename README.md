# which.place

A geography memory game with flag quizzes, a 3D globe, a flat map and an alphabetical list. Choose Timed for a stopwatch or Practice for an untimed round.

## Pages

Every game has its own address, so a link opens the right quiz directly.

| Maps | Flags |
| --- | --- |
| `/maps/world/` | `/flags/world/` |
| `/maps/africa/` | `/flags/africa/` |
| `/maps/asia/` | `/flags/asia/` |
| `/maps/europe/` | `/flags/europe/` |
| `/maps/north-america/` | `/flags/north-america/` |
| `/maps/south-america/` | `/flags/south-america/` |
| `/maps/oceania/` | `/flags/oceania/` |
| `/maps/us-states/` | `/flags/us-states/` |
| `/maps/canada/` (List only) | `/flags/canada/` |

The home page, `/`, opens one of the maps. It is the map you played last or, on a first visit, the one for your time zone: US States in the United States, your continent elsewhere, and World when the zone names no place, such as UTC. Until your first answer it also shows a short welcome with links to a few other quizzes. The browser reads the time zone to make this choice and does not send it anywhere; `src/navigation/local-map.ts` holds the zones. Because the map on `/` depends on who is looking, its title and description are about the site, and each map keeps its own page.

The address changes when you pick another game, and Back and Forward move between the games you opened. If a round is in progress, the game asks before it leaves. Old `/#flags` links go to `/flags/world/`.

A link can also carry round settings: `?mode=practice`, `?style=type` for flags and `?view=flat` or `?view=list` for maps. The address bar shows them while they differ from the defaults, so copying it shares the game as you see it. A link’s `view` applies to that visit and leaves your saved map view alone.

## Flags

Select **Flags** beside the logo or open `/flags/world/`. Choose World, a continent, the 50 US states or Canada’s 10 provinces and 3 territories from the top menu. Select **Maps** to return to the globe or flat map.

- **Match** shows a place name. Pick one of six flags or press 1–6.
- **Type** shows one flag. Enter the place name and press Enter or tap the arrow. Case, accents and punctuation are optional. US and Canadian rounds also accept postal abbreviations.
- **Hard** covers names, mottos and dates in US Match and Type. In World Match, it groups similar flags. Share a Hard round with `?difficulty=hard`. Retries keep the difficulty and Hard scores have their own history.
- **Skip** moves the flag to the end of the round without revealing the answer or changing your score, streak or attempt count. When one flag remains, answer it or select **Finish round**.
- Expand **Auto-advance** in **Round options** to set separate timings. By default, correct answers and skips advance immediately, and wrong answers wait three seconds. Pick a countdown of 1–5 seconds, Immediate for a brief notification while the next flag is playable, or Manual to wait for Next. Click the countdown or press Enter to move on early. The browser remembers these settings for both flag modes.
- A correct guess adds a point and extends your streak. A wrong guess reveals the answer and resets your streak.
- Finish early from **Round options** or play through the whole set. Review the flags and retry missed flags without a clock. Unplayed flags stay out of retries.

## Maps

- Matching ignores case, accents and punctuation. Exact matches count immediately. Type `UK` to score the United Kingdom. You can then type `Ukraine` in full or just finish with `raine`. Type `Niger` to score it, then continue with `ia` to score Nigeria too. The confirmation shows the map’s spelling, even when you use an alias.
- Open the game picker at the top, choose Timed or Practice, then select a map.
- Open the three-dot menu and choose **Globe**, **Flat map** or **List** under **Map view**. Switching views keeps the current round, clock, selected place and any text in the answer field. The browser remembers the view when local storage is available.
- **List** gives each place an alphabetical slot. Type answers in any order. The list scrolls to each new answer and highlights it. Select a blank for clues or use the score arrows to browse the remaining places. Canada’s 10 provinces and 3 territories have a list-only quiz.
- Drag with one finger or a mouse to rotate the globe or pan the flat map. On a Mac, smooth scrolling also moves the map. Pinch with two fingers, turn the mouse wheel or use the zoom buttons for more detail. Select the crosshair to return to the starting view.
- In US and continent games, the playable area stays in daylight. Drag past the coast to see night lights to the east and clouds to the west. Release a long drag to spring back toward the map. World allows unrestricted rotation.
- Click a place or a list entry to locate it. Select a place to ask for its first letter or reveal it. **First letter** fills an empty answer field and leaves any guess in progress alone. A right-click or Ctrl/Cmd-click opens the reveal dialog directly.
- Practice can locate a random missing place. Revealed answers are tracked separately from recalled answers. Finish a round to review answers or practice just the places you missed.
- Open the score ring to revisit places. The three-dot menu has help, reset and finish controls. If WebGL is unavailable, switch to the flat map or keep playing by typing names.

## Run history

Open **Round options → Run history** to filter results by game and mode. Match and Type have separate records for each flag set. Select a run to compare it with the previous run and your best earlier score. The score counts required places you recalled. Bonuses and reveals are listed separately. For two perfect timed scores, compare finish times. Missed-place practice compares only runs with the same set of places.

Finishing a played round saves its unique ID, finish date, game, mode, score totals, time for timed games and the set of place IDs for retries. The browser keeps the latest 200 runs in local storage. Resetting, leaving a round unfinished or playing in debug mode adds no result. You can clear history without changing your current game or map preference. If storage is unavailable, new results last only in the current tab.

## Optional analytics

The game runs without a PostHog account or any environment variables. Configured deployments automatically report page views, load times and round statistics to help improve the game. No prompt or setup is required from players. Turn off **Usage analytics** in **Privacy** or **Round options** to stop future reports immediately. This does not erase past reports or change local scores.

The game saves `which.place.analytics=off` in local storage across tabs. If the browser refuses the write, the game tries session storage so the choice survives reloads in this tab. If neither write succeeds, reporting stops for the current page and the switch warns that reloading may turn it back on. Turning analytics back on clears the saved preference without replaying missed events.

Development, debug mode, the standalone offline build and other origins hide the setting and send no events. Do Not Track and Global Privacy Control disable all PostHog reports and the menu explains why. If the preference cannot be read, reporting stops. There is no analytics SDK, session replay, automatic click capture or tracking cookie.

The switch controls reports from the game to PostHog. [GitHub Pages logs visitors’ IP addresses for security](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) when it serves which.place. The game cannot turn off that logging. If you change hosts or add a proxy, review the hosting notice in `src/components/site-footer.tsx` before changing DNS.

The which.place PostHog project uses a one-month retention period. [PostHog deletes expired reports in monthly batches](https://posthog.com/docs/privacy/data-storage#when-expired-events-are-deleted). Some reports can remain for about two extra months, and event backups can last about two weeks after deletion. If you change the retention setting, update the Privacy dialog and its checks in `tests/analytics.ts`.

### Configure a deployment

1. In a dedicated PostHog project, open **Settings → Project → Web analytics**, enable [cookieless tracking](https://posthog.com/tutorials/cookieless-tracking) and save. This setting affects all apps in the project. Without it, PostHog [drops these events](https://posthog.com/docs/data/ingestion-warnings) even if they appear in the live stream. Review access and retention before enabling analytics.
2. Set the following **build environment** variables. For GitHub Pages, use Settings → Secrets and variables → Actions → Variables in your own repository. For local production builds, use a Git-ignored `.env` file in the repository root. Shell variables take precedence. Forks can leave them unset.

| Variable | Value |
| --- | --- |
| `POSTHOG_PROJECT_TOKEN` | The project's public token starting with `phc_`. It is visible in the built JavaScript. Never use a personal API key. |
| `POSTHOG_REGION` | `us` or `eu`, matching the PostHog Cloud project |
| `ANALYTICS_ORIGIN` | Exact HTTPS origin, for example `https://quiz.example`, without a trailing slash |

3. Rebuild and deploy. Check the setting on the configured site. To disable analytics for the whole site, remove the variables and redeploy. Do not commit account settings or built files. The origin check prevents accidental reporting from copied builds. It cannot authenticate a sender with a public token.

### Events and reporting

All events include the game. Gameplay events add the selected quiz region, play style and round kind. The game sends no guesses, individual place IDs, round identifiers, saved history, raw URLs, query strings or referrer. It disables PostHog person profiles and GeoIP enrichment for these [capture events](https://posthog.com/docs/api/capture).

| Event | Trigger and fields |
| --- | --- |
| `$pageview` | Once on arrival and once for each game address you move to, including with Back and Forward. The reported URL is built from the configured origin and the page’s path, such as `/flags/europe/`. Query strings, including round settings, are never sent. |
| `game_ready` | Once per page load. Milliseconds to the first game's controls and the first HTML byte (`controls_ms`, `ttfb_ms`), rounded to 100 ms. Images may still be loading. |
| `round_started` | Start the clock, answer or reveal a map place, or begin typing, answering or skipping flags. Pauses, further skips and view changes keep the same round. |
| `round_finished` | Finish manually or reach the end. Includes `completed`, `total`, `found`, `bonus`, `revealed` and `elapsed_ms` (rounded to seconds, null for practice). Revealed counts wrong answers for flags. Resetting or leaving a game sends no finish. |
| `retry_requested` | Choose to practice missed places. The next round has kind `retry`. |

Filter reports by `app = which.place`. PostHog uses the request IP address, browser user agent and host to generate a daily ID. Events can be linked within a day. Review disclosure, access, retention and applicable consent requirements before enabling automatic collection. If your deployment requires prior permission, leave the analytics variables unset.

For approximate daily visitors, count unique users with a `$pageview` event each day. For daily active players, use `round_started`. Daily IDs rotate, so monthly unique counts can count returning players repeatedly. Network or browser changes can also split a player, and players sharing a network and browser configuration can be grouped together.

Compare total starts, completed finishes and retry requests by game and style. These are independent counts. They cannot reconstruct an individual round, and some events may be blocked or fall outside the reporting window.

Run `npm run test:analytics` to exercise a configured production build with a fake token and intercepted requests. It needs no account and sends no events to PostHog.

## Development

Start with the [map screen](src/games/maps/map-game.tsx) or [flag screen](src/games/flags/flag-game.tsx). Each game keeps its controls, hooks and rules together. Both use [shared round and scoring logic](src/games/shared/). The [state machine guide](docs/state-machines.md) maps interactions to source files and tests.

Use Node 24 or newer. Node runs the TypeScript scripts and tests directly. Use explicit `.ts` extensions for local imports in those files. Run these commands from the project directory.

```sh
npm ci
npm run dev
npm test
npm run test:browser
```

The data tests check the page list, flag sets and choices, the answer index, camera framing and tile inventory. The browser test runs a production build, checks its HTML files, serves them from a temporary local static server and drives Chrome with Playwright. It opens every page, then checks links, history, both games and their settings. It uses installed Chrome by default. Set BROWSER=chromium to use a Playwright Chromium installation.

- `npm run check` type-checks the game, Astro pages, build scripts and tests. The tests use their own TypeScript project to keep browser fixtures out of the game’s global types.
- `npm run build` runs those checks and builds the site in `dist`. The Pages workflow publishes this directory.
- `npm run preview` serves that build locally.
- `npm run test:pages` checks the built HTML without a browser: titles, descriptions, canonical URLs, sharing tags, structured data, links and which code each page loads.
- `npm run offline` creates a separate, self-contained `dist/Which Place.html` for offline play. It embeds the flags and all levels of terrain, and keeps its routes in the URL fragment, such as `#flags/europe`. A new web build clears this file. `npm run test:offline` builds it and plays it from disk.
- `npm run measure -- --dir dist --pages /,/flags/world/` records load times and transfer sizes in Chrome. See [Measuring page loads](#measuring-page-loads).
- Add `?debug=true` to show answer toggles.

### How the site is built

[Astro](https://astro.build) generates one static HTML file per game from the definitions in `src/games/maps/modes.ts` and `src/games/flags/modes.ts`. `src/navigation/site.ts` turns them into routes, titles and descriptions, which also feed `sitemap.xml`. Each page carries its own metadata, a short introduction and links to every other game, all readable without JavaScript. Once the game starts, the same description and links stay in the page behind the footer’s About button.

The games are React components that run only in the browser. A map page loads the map and a flag page loads the flags. The other game is fetched only when you switch to it. `src/navigation/shell.tsx` keeps the address bar, the page’s metadata and the game in step, so moving between games does not reload the page. Astro and the shell both take that metadata from `metadata()` in `src/navigation/site.ts`. `scripts/preload.ts` lists each page’s code in its `<head>` so the browser fetches it along with the HTML.

The build is plain files with no server code. Any static host works if it serves `index.html` for a directory, redirects to the trailing slash and uses `404.html` for missing pages. GitHub Pages does. Cloudflare Pages and Vercel have not been tried with this build; Vercel may need `trailingSlash: true` in `vercel.json`. Canonical URLs always name `https://which.place`, set as `site` in `astro.config.ts`.

### Measuring page loads

`scripts/measure.ts` loads each page in Chrome with an empty cache, then again in a second tab of the same browser context. It records the first byte, first and largest contentful paint, layout shift, the time until the answer field or the first flag accepts input, and the bytes transferred by then and in total. By default it throttles to Chrome’s Fast 4G preset with a processor four times slower, takes 12 samples per page and prints medians. `--profile none` turns throttling off, `--out file.csv` saves every sample and `--url https://example.com` measures a deployed site in place of a local directory.

## License

Copyright (c) 2025-2026 Pieter Ouwerkerk. The original Which Place code and
documentation are available under the [MIT License](LICENSE).

Third-party software, datasets, maps, flags, fonts and other artwork retain
their own terms. See [third-party credits](THIRD_PARTY.md) for sources and
licensing details.

Open **About → Credits** to download the MIT license, third-party notices
and adapted country data (ODbL 1.0). Keep `dist/LICENSE.txt`,
`dist/third-party-notices.txt` and `dist/countries.json` with the web build.
The standalone HTML file includes all three. Run `npm run build`, then `npm run offline`
and `node tests/notices.ts` to verify both distributions.

## Geography

[US Atlas](https://github.com/topojson/us-atlas) supplies 10m state boundaries. DC and the five included territories are bonuses. [World Atlas](https://github.com/topojson/world-atlas) supplies 50m country boundaries. Vite extracts a compact roster from [world-countries](https://github.com/mledoze/countries) (ODbL). The game uses the installed dataset’s `unMember` flag as a scoring convention, with 194 required entries including Vatican City. Other entries are bonuses and Antarctica is excluded. Check `vite.config.ts` and `src/loaders/world-countries.ts` for the exact rules. Small places and entries without polygons have point markers.

### Flag artwork

World and continent quizzes use the same 194 required entries as the maps, without bonuses. [Hata](https://github.com/johnmorrisdotca/hata) provides the SVGs at their original proportions and the US and Canadian subdivision names. Vite bundles the images locally. See [the source and licence manifest](https://github.com/johnmorrisdotca/hata/blob/main/docs/provenance.md) for individual credits, including [Oman](https://commons.wikimedia.org/wiki/File:Flag_of_Oman.svg). See [third-party credits](THIRD_PARTY.md#flags) for the licensing caveat about its emblem.

US Hard artwork is generated by Sharp during the Astro and offline builds. The original SVGs stay intact. After a Hata update, review all 50 flags against `scripts/state-lettering.ts`. Each mask follows a path on a 400-unit-wide flag and uses an opaque 50/50 RGB blend of the local background and lettering colors. Empty entries keep the original artwork. With Tesseract and its English data installed, run `node scripts/review-lettering.ts` to generate `.cache/flag-review.html` with side-by-side previews and OCR candidates. Check curved seals and small ribbons by eye as OCR can miss them. World Match uses curated groups in `src/games/flags/hard.ts` and compares the colors in an 8 × 6 grid to fill the remaining choices.

## Flat map

Both views use the same terrain atlas, detail tiles and regional lighting. OpenLayers handles the north-up Web Mercator camera, place outlines and hit testing. The flat renderer projects the terrain directly into each frame. When you change views, a mesh bends the map into a sphere or unfolds it. The game respects reduced motion and uses a 2D canvas with the overview image when WebGL is unavailable. The fallback skips the fold, detailed terrain tiles and lighting effects.

## Terrain

All zoom levels use [Natural Earth I 10m](https://www.naturalearthdata.com/downloads/10m-raster-data/10m-natural-earth-1/) with shaded relief, water and drainages. Natural Earth data is public domain. All textures live under `public/terrain`.

Map pages preload a 1024 × 512 preview while the game code downloads. Flag pages fetch no terrain. The globe requests the full overview when it mounts. The first available image is shown immediately and the preview fades into the overview unless reduced motion is enabled. If either image fails, the other remains usable. The app uses the overview until the camera settles, then requests up to 12 visible tiles, with at most four detail requests in flight. A failed tile leaves the overview in place.

The prebuilt tiles are included. To regenerate the 10,800 × 5,400 and 21,600 × 10,800 levels, extract the large [source GeoTIFF](https://naturalearth.s3.amazonaws.com/10m_raster/NE1_HR_LC_SR_W_DR.zip) outside this repository and run the following command with uv.

```sh
uv run scripts/terrain.py /path/to/NE1_HR_LC_SR_W_DR.tif
```

Rebuild the 4096 × 2048 overview and the loading preview from the checked-in 12-column tiles with ImageMagick 7. This keeps lakes and rivers consistent when zooming and requires no source download.

```sh
bash scripts/overview.sh
```

The tile generator outputs 900-pixel tiles with four pixels of overlap on every side. Keep the gutter, tile size and column counts in sync with `src/rendering/globe/terrain.ts`.

## Regional lighting

The globe builds a one-degree distance map from the selected game's polygons and island markers. It uses this map for both the lighting transition and the camera margin. Practice rounds keep the whole game area. Reduced motion skips the fade and return animation.

`public/terrain/sky.webp` packs two grayscale maps into a single texture. The upper half uses NASA Earth Observatory’s [2016 Black Marble night lights](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/). The lower half uses the [Blue Marble cloud composite](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/) by Reto Stöckli, NASA Goddard. The lighting and cloud cover are illustrative. No live weather service is involved.

To rebuild the texture, download the [night lights](https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144897/BlackMarble_2016_01deg_gray.jpg) as `lights.jpg` and [clouds](https://assets.science.nasa.gov/content/dam/science/esd/eo/content-feature/bluemarble/images/cloud_combined_2048.jpg) as `clouds.jpg`, then run ImageMagick.

```sh
magick \( lights.jpg -resize 1536x768 -gamma 1.45 \) \
  \( clouds.jpg -resize 1536x768 -blur 0x0.7 \) \
  -colorspace gray -append -strip -quality 68 public/terrain/sky.webp
```

## Future ideas

- Add Canadian provinces to the maps, along with capitals, rivers and territory challenges.
- Show the count of missing places per continent in World practice.
- Keep personal bests by mode in localStorage.
- Support head-to-head rounds using WebRTC or WebSockets.
