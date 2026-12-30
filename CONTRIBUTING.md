# Contributing to Which Place

For a bug fix, start by reproducing the problem. Save the quiz URL, browser, device and steps so someone else can try it. For a new game or a change to scoring, describe how a player would use it before tackling a large change.

## Run the game

Use Node.js 24, the version used by the [Pages workflow](.github/workflows/pages.yml). Run `npm ci` and `npm run dev` from the repository root. Open the URL printed by Astro. If Astro starts in the background, use `npm run dev -- status` to find the URL and `npm run dev -- stop` to shut it down.

Add `?debug=true` to a map URL to toggle answers without saving a run.

## Find the right code

| If you’re changing… | Start here |
| --- | --- |
| Maps, lists, flags or capitals | [Map game](src/games/maps/map-game.tsx) or [flag and capital games](src/games/flags/flag-game.tsx). Each directory contains the screen, controls and rules for that game. |
| Scoring, timers or history | [Shared game logic](src/games/shared/) and the [state machine guide](docs/state-machines.md), which links interactions to tests. |
| Quiz URLs and page titles | [Route definitions](src/navigation/site.ts) and the [navigation shell](src/navigation/shell.tsx). Keep saved game IDs stable so existing run history still works. |
| Geography or artwork | [Map data, flag artwork and texture recipes](docs/maps-and-flags.md). The terrain files are already in the repository. |
| Usage reports or privacy | [Analytics guide](docs/analytics.md) and [analytics code](src/analytics/). Leave the deployment variables unset for local development. |

Astro builds a static page for each quiz. React runs the game in the browser. Each page loads its own game first and fetches the other game when you switch. The [page tests](tests/pages.ts) check that split.

Node runs the TypeScript scripts and tests directly. Include the `.ts` extension on their local imports.

## Check your change

Start with `npm test` for game rules and data. For a full check, run these commands in order.

```sh
npm test
npm run test:browser
npm run test:offline
node tests/notices.ts
npm run test:analytics
```

The browser tests use Google Chrome. To use Playwright’s Chromium instead, run `npx playwright install chromium` and set `BROWSER=chromium` in your environment.

- **Browser** runs the type checks, builds the site, verifies the HTML and plays all three games. Run `npm run check` for type checks alone or `npm run test:pages` to recheck existing HTML.
- **Offline** builds and plays `dist/Which Place.html` from disk. It embeds flags and terrain and uses links like `#flags/europe`. Run this after the web build, which clears `dist/`.
- **Notices** checks the license and credits in both builds.
- **Analytics** uses a temporary build with a test token and intercepts requests. You don’t need a PostHog account.

To measure loading performance after a web build, run `npm run measure -- --dir dist --pages /,/flags/world/`. The [measurement script](scripts/measure.ts) compares cold and warm loads in Chrome. By default it takes 12 samples per page with Fast 4G and a 4× CPU slowdown. Use `--profile none` to remove throttling or `--out file.csv` to keep individual samples. To measure a deployment, replace `--dir dist` with `--url https://example.com`.

## Open a pull request

- Branch from the latest `main` and target `main`. Keep each change independently reviewable. Describe the work in the branch name, commits and PR title. Put issue references in the description.
- Explain what changed and how you tested it. For a bug fix, add a regression test where possible.
- For visual changes, embed **Before** and **After** screenshots in the PR body. Use the same game state and viewport size. Crop out personal information.
- For new artwork or data, include the source, author, license and any changes in [third-party credits](THIRD_PARTY.md). Check that both builds include the required notices.
- Keep credentials, local configuration and build output out of commits.

## Publish your own build

Run `npm run build` and `npm run preview` to try the production site locally. Publish the contents of `dist/` at the root of a static host that serves directory indexes, redirects to trailing slashes and uses `404.html` for missing pages.

For a fork, review [CNAME](CNAME), the site URL in [astro.config.ts](astro.config.ts), the [expected URLs](tests/expected-pages.ts) and the [footer links and privacy notice](src/components/site-footer.tsx). The Pages workflow deploys from `main` when enabled. [Analytics](docs/analytics.md) is optional.

Keep `LICENSE.txt`, `third-party-notices.txt` and `countries.json` with the web build. Players can download all three under **About → Credits** in both editions.
