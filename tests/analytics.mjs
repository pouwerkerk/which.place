import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { build } from "vite";

// Build with fake settings. Every request, including the site, stays in Playwright.
const origin = "https://quiz.example";
const fork = "https://fork.example";
const token = "phc_which_place_test";
const endpoint = "https://eu.i.posthog.com/i/v0/e/";
Object.assign(process.env, {
  POSTHOG_PROJECT_TOKEN: token,
  POSTHOG_REGION: "eu",
  ANALYTICS_ORIGIN: origin,
});
const outDir = await mkdtemp(join(tmpdir(), "which-place-analytics-"));
let browser;
try {
  await build({ build: { outDir }, logLevel: "error" });
  browser = await chromium.launch({
    channel: process.env.BROWSER || "chrome",
    args: ["--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const userAgent = await page.evaluate(() => navigator.userAgent);
  page.setDefaultTimeout(8000);
  const events = [];
  const errors = [];
  let blocked = false;
  page.on("pageerror", (err) => errors.push(err.message));
  await page.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if ([origin, fork].includes(url.origin)) {
      const file = url.pathname === "/" ? "index.html" : url.pathname;
      return route.fulfill({ path: join(outDir, file) });
    }
    if (url.href !== endpoint || request.method() !== "POST") {
      errors.push(request.url());
      return route.abort();
    }
    if (request.headers().referer || request.headers().cookie)
      errors.push("Unexpected referrer or cookie");
    events.push(request.postDataJSON());
    if (blocked) return route.abort();
    return route.fulfill({
      json: { status: 1 },
      headers: { "Access-Control-Allow-Origin": origin },
    });
  });

  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const sharing = page.getByRole("checkbox", { name: "Share game stats" });
  const toggle = async () => {
    await click("Round options");
    await sharing.click();
    await click("Close");
  };
  const finish = async () => {
    await click("Round options");
    await click("Finish & show answers");
    await click("Finish");
  };
  const checkEvents = async (...expected) => {
    await page.waitForLoadState("networkidle");
    assert.deepEqual(
      events.map((e) => e.event),
      expected,
    );
    assert.deepEqual(errors, []);
    for (const event of events) {
      assert.equal(event.api_key, token);
      assert.equal(event.distinct_id, "$posthog_cookieless");
      assert.equal(new Date(event.timestamp).toISOString(), event.timestamp);
      assert.equal(event.properties.$cookieless_mode, true);
      assert.equal(event.properties.$host, new URL(origin).host);
      assert.equal(event.properties.$raw_user_agent, userAgent);
      if (event.event === "game_ready")
        assert.ok(!("round_id" in event.properties));
      else assert.match(event.properties.round_id, /^[\da-f-]{36}$/);
      assert.equal(event.properties.app, "which.place");
      assert.equal(event.properties.$process_person_profile, false);
      assert.equal(event.properties.$geoip_disable, true);
      assert.deepEqual(Object.keys(event).sort(), [
        "api_key",
        "distinct_id",
        "event",
        "properties",
        "timestamp",
      ]);
      const allowed = [
        "$cookieless_mode",
        "$host",
        "$raw_user_agent",
        "round_id",
        "app",
        "game",
        "style",
        "region",
        "kind",
        "$process_person_profile",
        "$geoip_disable",
        "controls_ms",
        "ttfb_ms",
        "total",
        "found",
        "revealed",
        "bonus",
        "completed",
        "elapsed_ms",
      ];
      assert.deepEqual(
        Object.keys(event.properties).filter((k) => !allowed.includes(k)),
        [],
      );
    }
  };
  const latestRun = () =>
    page.evaluate(
      () => JSON.parse(localStorage.getItem("which.place.runs.v1"))[0],
    );
  const start = "round_started",
    end = "round_finished",
    retry = "retry_requested";
  const guess = page.locator("#guess:enabled");
  await page.goto(origin);
  // A previous opt-in only covered per-round IDs.
  await page.evaluate(() =>
    localStorage.setItem("which.place.analytics.v1", "yes"),
  );
  await page.reload();
  await guess.fill("Texas");
  await finish();
  await page.locator(".drawer[open]").waitFor();
  await checkEvents();
  await click("Close list");
  await toggle();
  await page.reload();
  await guess.fill("Ohio");
  await click("Pause");
  await click("Resume round");
  await click("Round options");
  await click("Run history");
  await click("Close history");
  await guess.fill("Texas");
  await finish();
  await click("Practice missed places");
  await guess.fill("Alaska");
  await finish();
  await checkEvents("game_ready", start, end, retry, start, end);
  assert.equal(events[0].properties.game, "map");
  assert.ok(events[0].properties.controls_ms >= 0);
  assert.equal(events[1].properties.style, "globe");
  assert.equal(events[1].properties.kind, "timed");
  assert.equal(events[2].properties.found, 2);
  assert.equal(events[2].properties.completed, false);
  const roundId = (index) => events[index].properties.round_id;
  assert.equal(roundId(2), roundId(1));
  assert.equal(roundId(3), roundId(1));
  assert.equal(events[4].properties.kind, "retry");
  assert.notEqual(roundId(4), roundId(1));
  assert.equal(roundId(5), roundId(4));
  assert.equal(events[5].properties.total, 48);

  events.length = 0;
  await page.evaluate(() =>
    localStorage.setItem("which.place.mapView", "flat"),
  );
  await page.reload();
  await guess.fill("Texas");
  await finish();
  await checkEvents("game_ready", start, end);
  assert.equal(events[1].properties.style, "flat");
  assert.equal(events[2].properties.elapsed_ms, (await latestRun()).elapsedMs);

  events.length = 0;
  await page.goto(origin + "/?private=never-send#flags");
  await click("Choose flag set");
  await click("Practice");
  await page.getByRole("button", { name: /^Canada/ }).click();
  await click("Type");
  await click("Round options");
  await click("Auto-advance");
  await page.getByRole("combobox", { name: "Wrong answer" }).selectOption("0");
  await click("Close");
  await click("Skip");
  const wrong = async () => {
    const input = page.locator(".flag-form input");
    await input.fill("never-send-this-guess");
    await input.press("Enter");
  };
  await wrong();
  await finish();
  await click("Retry 1 missed");
  blocked = true;
  await wrong();
  await page.locator(".flag-review").waitFor();
  await checkEvents("game_ready", start, end, retry, start, end);
  const run = await latestRun();
  assert.equal(run.kind, "retry");
  assert.equal(run.revealed, 1);
  assert.equal(events[1].properties.kind, "practice");
  assert.equal(events[1].properties.region, "CA");
  assert.equal(events[1].properties.style, "Type");
  assert.equal(events[2].properties.completed, false);
  assert.equal(events[2].properties.revealed, 1);
  assert.equal(events[5].properties.completed, true);
  assert.equal(events[5].properties.total, run.total);
  assert.equal(events[5].properties.found, run.found);
  assert.equal(events[5].properties.revealed, run.revealed);
  assert.equal(roundId(5), roundId(4));
  assert.notEqual(roundId(5), roundId(1));
  assert.notEqual(roundId(5), run.id);
  assert.ok(!JSON.stringify(events).includes("never-send"));

  events.length = 0;
  await toggle();
  await click("Play again");
  await wrong();
  await finish();
  await checkEvents();
  // Even previously saved consent cannot enable analytics on a fork or in debug.
  await page.addInitScript(() =>
    localStorage.setItem("which.place.analytics.v2", "yes"),
  );
  await page.addInitScript(() => {
    const params = new URLSearchParams(location.search);
    if (params.has("gpc"))
      Object.defineProperty(navigator, "globalPrivacyControl", { value: true });
    if (params.has("dnt"))
      Object.defineProperty(navigator, "doNotTrack", { value: "1" });
  });
  for (const url of [fork + "/#flags", origin + "/?debug=true#flags"]) {
    await page.goto(url);
    await click("Skip");
    await click("Round options");
    assert.equal(await sharing.count(), 0);
    await checkEvents();
  }
  for (const [query, reason] of [
    ["gpc", "Global Privacy Control"],
    ["dnt", "Do Not Track"],
    ["gpc&dnt", "Do Not Track and Global Privacy Control"],
  ]) {
    await page.goto(origin + "/?" + query + "#flags");
    await click("Skip");
    await finish();
    await page.locator(".flag-review").waitFor();
    await click("Round options");
    assert.ok(await sharing.isVisible());
    assert.ok(await sharing.isDisabled());
    assert.equal(await sharing.isChecked(), false);
    const info = await sharing.getAttribute("aria-describedby");
    assert.ok((await page.locator("#" + info).innerText()).includes(reason));
    await checkEvents();
  }
  console.log(
    "Verified opt-in, map and flag rounds, retries, blocked requests, payloads, opt-out and origin checks.",
  );
} finally {
  await browser?.close();
  await rm(outDir, { recursive: true, force: true });
}
