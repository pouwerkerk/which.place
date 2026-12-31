# Optional analytics

The game runs without a PostHog account or any environment variables. Configured deployments automatically report page views, load times and round statistics to help improve the game. Turn off **Usage analytics** in **Privacy** or **Round options** to stop future reports immediately. This does not erase past reports or change local scores.

## Privacy controls

When a player opts out, the game saves `which.place.analytics=off` in local storage across tabs. If the browser refuses the write, the game tries session storage so the choice survives reloads in this tab. If neither write succeeds, reporting stops for the current page and the switch warns that reloading may turn it back on. Turning analytics back on clears the saved preference without replaying missed events.

Development, debug mode, the standalone offline build and other origins hide the setting and send no events. Do Not Track and Global Privacy Control disable all PostHog reports and the menu explains why. If the preference cannot be read, reporting stops. There is no analytics SDK, session replay, automatic click capture or tracking cookie.

The switch controls reports from the game to PostHog. [GitHub Pages logs visitors’ IP addresses for security](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) when it serves which.place. The game cannot turn off that logging. The game shows this hosting notice only on `which.place`.

The which.place PostHog project uses a one-month retention period. [PostHog deletes expired reports in monthly batches](https://posthog.com/docs/privacy/data-storage#when-expired-events-are-deleted). Some reports can remain for about two extra months, and event backups can last about two weeks after deletion. The [Privacy dialog](../src/components/site-footer.tsx) describes US processing and this retention schedule. If you use a different region, retention period or host, change the disclosure and [its tests](../tests/analytics.ts) before deployment.

## Configure a deployment

Leave the variables unset until you’ve reviewed access, retention, disclosure and any consent requirements for your deployment. This integration starts reporting automatically on the configured origin.

In a dedicated PostHog project, open **Settings → Project → Web analytics**, enable [cookieless tracking](https://posthog.com/tutorials/cookieless-tracking) and save. This setting affects all apps in the project. Without it, PostHog [drops these events](https://posthog.com/docs/data/ingestion-warnings) even if they appear in the live stream.

Set these three variables at build time. For GitHub Pages, use Settings → Secrets and variables → Actions → Variables in your own repository. For local production builds, use a Git-ignored `.env` file in the repository root. Shell variables take precedence. Forks can leave them unset.

| Variable | Value |
| --- | --- |
| `POSTHOG_PROJECT_TOKEN` | The project's public token starting with `phc_`. It is visible in the built JavaScript. Never use a personal API key. |
| `POSTHOG_REGION` | `us` or `eu`, matching the PostHog Cloud project |
| `ANALYTICS_ORIGIN` | Exact HTTPS origin, for example `https://quiz.example`, without a trailing slash |

Rebuild and deploy. Check the setting on the configured site. To disable analytics for the whole site, remove the variables and redeploy. Do not commit account settings or built files. The origin check prevents accidental reporting from copied builds. It cannot authenticate a sender with a public token.

## Events and reporting

The [capture code](../src/analytics/analytics.ts) includes the game, timestamp, host and browser user agent with each event. Gameplay events add the selected quiz region, play style and round kind. The game sends no guesses, individual place IDs, round identifiers, saved history, raw URLs, query strings or referrer. It disables PostHog person profiles and GeoIP enrichment for these [capture events](https://posthog.com/docs/api/capture).

| Event | Trigger and fields |
| --- | --- |
| `$pageview` | Once on arrival and once for each game address you move to, including with Back and Forward. The reported URL is built from the configured origin and the page’s path, such as `/flags/europe/`. Query strings, including round settings, are never sent. |
| `game_ready` | Once per page load. Milliseconds to the first game's controls and the first HTML byte (`controls_ms`, `ttfb_ms`), rounded to 100 ms. Images may still be loading. |
| `round_started` | Start the clock, answer or reveal a map place, or begin typing, answering or skipping flag or capital questions. Pauses, further skips and view changes keep the same round. |
| `round_finished` | Finish manually or reach the end. Includes `completed`, `total`, `found`, `bonus`, `revealed` and `elapsed_ms` (rounded to seconds, null for practice). On maps, revealed includes bonus places. For flags and capitals, it counts wrong answers. Resetting or leaving a game sends no finish. |
| `retry_requested` | Choose to practice missed places. The next round has kind `retry`. |

## Read the numbers

Filter reports by `app = which.place`. PostHog uses the request IP address, browser user agent and host to generate a daily ID. Events can be linked within a day.

For approximate daily visitors, count unique users with a `$pageview` event each day. For daily active players, use `round_started`. Daily IDs rotate, so monthly unique counts can count returning players repeatedly. Network or browser changes can also split a player, and players sharing a network and browser configuration can be grouped together.

Compare total starts, completed finishes and retry requests by game and style. These are independent counts. They cannot reconstruct an individual round, and some events may be blocked or fall outside the reporting window.

## Test locally

Run `npm run test:analytics` to exercise a configured production build with a fake token and intercepted requests. It needs no account and sends no events to PostHog.
