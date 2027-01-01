import { savedRuns } from "./saved-runs.ts";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "astro";
import { chromium } from "playwright";
import { home, pages, zone } from "./expected-pages.ts";
import { resolveFile } from "./static-server.ts";

// Build with fake settings. Every request, including the site, stays in Playwright.
const origin = "https://which.place";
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
  await build({ outDir, logLevel: "error" });
  browser = await chromium.launch({
    channel: process.env.BROWSER || "chrome",
    args: ["--enable-unsafe-swiftshader"],
  });
  const context = await browser.newContext({
    reducedMotion: "reduce",
    timezoneId: zone,
  });
  const page = await context.newPage();
  const userAgent = await page.evaluate(() => navigator.userAgent);
  page.setDefaultTimeout(8000);
  const events: {
    api_key: string;
    distinct_id: string;
    event: string;
    timestamp: string;
    properties: Record<string, unknown> & { $pathname?: string };
  }[] = [];
  const errors: string[] = [];
  let blocked = false;
  page.on("pageerror", (err) => errors.push(err.message));
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if ([origin, fork].includes(url.origin)) {
      const found = await resolveFile(outDir, url.pathname);
      return found?.file
        ? route.fulfill({ path: found.file })
        : route.fulfill({ status: 404 });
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

  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const sharing = page.getByRole("checkbox", { name: "Usage analytics" });
  const openPrivacy = async () => {
    await click("Privacy");
    const dialog = page.getByRole("dialog", { name: "Privacy" });
    const overview = await dialog.innerText();
    assert.match(overview, /first page view/);
    assert.match(overview, /new ID each day/);
    assert.match(overview, /Backups can last longer/);
    const summary = dialog.locator("summary");
    await summary.press("Enter");
    const notice = await dialog.innerText();
    for (const text of [overview, notice]) {
      assert.match(text, /GitHub Pages logs your IP address for security/);
      assert.match(text, /expire after one month/);
      assert.match(text, /monthly batches/);
    }
    assert.match(notice, /Page views, quiz regions and game modes/);
    assert.match(notice, /ID that changes daily/);
    assert.match(notice, /about two more months/);
    assert.match(notice, /about two weeks after deletion/);
    assert.match(notice, /Your time zone stays on this device/);
    await summary.press("Space");
    assert.equal(await dialog.innerText(), overview);
    return overview;
  };
  const toggle = async () => {
    await click("Round options");
    const enabled = await sharing.isChecked();
    // Enable in Round options and opt out from the footer.
    if (!enabled) await sharing.click();
    await click("Close");
    assert.match(await openPrivacy(), /IP address and browser details/);
    assert.ok(await sharing.isChecked());
    if (enabled) await sharing.click();
    await click("Close privacy");
    await click("Round options");
    assert.equal(await sharing.isChecked(), !enabled);
    await click("Close");
  };
  const finish = async () => {
    await click("Round options");
    await click("Finish & show answers");
    await click("Finish");
  };
  const checkEvents = async (...expected: string[]) => {
    await page.waitForLoadState("networkidle");
    assert.deepEqual(
      events.map((e) => e.event),
      expected,
    );
    assert.deepEqual(errors, []);
    // The time zone picks the home page's map and goes no further.
    assert.ok(!JSON.stringify(events).includes(zone));
    for (const event of events) {
      assert.equal(event.api_key, token);
      assert.equal(event.distinct_id, "$posthog_cookieless");
      assert.equal(new Date(event.timestamp).toISOString(), event.timestamp);
      assert.equal(event.properties.$cookieless_mode, true);
      assert.equal(event.properties.$host, new URL(origin).host);
      assert.equal(event.properties.$raw_user_agent, userAgent);
      if (event.event === "$pageview") {
        // Only the clean address of a real page, with the game it belongs to.
        const path = event.properties.$pathname;
        const known = [home, ...pages].find((p) => p.path === path);
        assert.ok(known, path);
        assert.equal(
          event.properties.game,
          known.game === "maps" ? "map" : known.game,
        );
        assert.equal(event.properties.$current_url, origin + path);
        for (const key of ["region", "kind", "style", "total", "found"])
          assert.ok(!(key in event.properties));
      }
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
        ...(event.event === "$pageview" ? ["$pathname", "$current_url"] : []),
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
  const latestRun = async () => (await savedRuns(page))[0];
  const start = "round_started",
    end = "round_finished",
    retry = "retry_requested";
  const guess = page.locator("#guess:enabled");
  // The home page's welcome repeats a few link names.
  const follow = (name: string) =>
    page
      .getByRole("link", { name, exact: true })
      .and(page.locator("a:not(.welcome a)"))
      .click();
  const viewed = () =>
    events
      .filter((e) => e.event === "$pageview")
      .map((e) => e.properties.$pathname);
  await page.goto(origin);
  await guess.waitFor();
  await checkEvents("$pageview", "game_ready");
  assert.equal(events[0].properties.game, "map");
  assert.deepEqual(viewed(), ["/"]);
  assert.deepEqual(
    await page.evaluate(() =>
      Object.keys(localStorage).filter((key) =>
        key.startsWith("which.place.analytics"),
      ),
    ),
    [],
  );
  assert.deepEqual(await page.context().cookies(), []);

  // Each address is one view: choosing a map, Back and Forward report the
  // new page, and changing a setting in the query string reports nothing.
  events.length = 0;
  await click("Choose game");
  await follow("Africa");
  await page.waitForURL(origin + "/maps/africa/");
  await guess.waitFor();
  await click("Choose game");
  await click("Practice");
  await follow("Africa");
  await page.waitForURL(origin + "/maps/africa/?mode=practice");
  await guess.waitFor();
  await page.goBack();
  await page.waitForURL(origin + "/?mode=practice");
  await guess.waitFor();
  await page.goForward();
  await page.waitForURL(origin + "/maps/africa/?mode=practice");
  await guess.waitFor();
  await checkEvents("$pageview", "$pageview", "$pageview");
  assert.deepEqual(viewed(), ["/maps/africa/", "/", "/maps/africa/"]);
  assert.ok(!JSON.stringify(events).includes("practice"));

  // Back already changed the URL, but cancelling leaves the same game on
  // screen. Neither the rejected page nor the return is another view.
  events.length = 0;
  await guess.fill("Kenya");
  await page.goBack();
  await click("Cancel");
  await page.waitForURL(origin + "/maps/africa/?mode=practice");
  await checkEvents(start);

  await page.goto(origin);
  await guess.waitFor();
  await page.waitForLoadState("networkidle");
  events.length = 0;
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
  await checkEvents(start, end, retry, start, end);
  assert.equal(events[0].properties.style, "globe");
  assert.equal(events[0].properties.kind, "timed");
  assert.equal(events[1].properties.found, 2);
  assert.equal(events[1].properties.completed, false);
  assert.equal(events[3].properties.kind, "retry");
  assert.equal(events[4].properties.total, 48);

  events.length = 0;
  await page.evaluate(() =>
    localStorage.setItem("which.place.mapView", "flat"),
  );
  // The US States map reports as its own page, not as the home page.
  await page.goto(origin + "/maps/us-states/");
  await guess.fill("Texas");
  await finish();
  await checkEvents("$pageview", "game_ready", start, end);
  assert.deepEqual(viewed(), ["/maps/us-states/"]);
  const controls = events[1].properties.controls_ms;
  assert.ok(typeof controls === "number");
  assert.equal(controls % 100, 0);
  assert.equal(events[2].properties.style, "flat");
  const { elapsedMs } = await latestRun();
  assert.ok(elapsedMs !== null);
  assert.equal(
    events[3].properties.elapsed_ms,
    Math.round(elapsedMs / 1000) * 1000,
  );

  events.length = 0;
  await page.goto(origin + "/?private=never-send#flags");
  await page.locator(".flag-grid").waitFor();
  // The old flags link redirects before the home page reports anything.
  await checkEvents("$pageview", "game_ready");
  assert.equal(events[0].properties.game, "flags");
  assert.deepEqual(viewed(), ["/flags/world/"]);
  assert.equal(page.url(), origin + "/flags/world/?private=never-send");
  assert.ok(!JSON.stringify(events).includes("never-send"));
  events.length = 0;
  await click("Choose flag set");
  await click("Practice");
  await page
    .getByRole("link", { name: "Canada · Provinces & territories" })
    .click();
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
  await checkEvents("$pageview", start, end, retry, start, end);
  assert.deepEqual(viewed(), ["/flags/canada/"]);
  events.shift();
  const run = await latestRun();
  assert.equal(run.kind, "retry");
  assert.equal(run.revealed, 1);
  assert.equal(events[0].properties.kind, "practice");
  assert.equal(events[0].properties.region, "CA");
  assert.equal(events[0].properties.style, "Type");
  assert.equal(events[1].properties.completed, false);
  assert.equal(events[1].properties.revealed, 1);
  assert.equal(events[4].properties.completed, true);
  assert.equal(events[4].properties.total, run.total);
  assert.equal(events[4].properties.found, run.found);
  assert.equal(events[4].properties.revealed, run.revealed);
  assert.ok(!JSON.stringify(events).includes(run.id));
  assert.ok(!JSON.stringify(events).includes("never-send"));

  events.length = 0;
  blocked = false;
  const preference = () =>
    page.evaluate(() => localStorage.getItem("which.place.analytics"));
  await toggle();
  assert.equal(await preference(), "off");
  await click("Play again");
  await wrong();
  await finish();
  await checkEvents();
  await page.reload();
  await click("Skip");
  await checkEvents();
  await toggle();
  assert.equal(await preference(), null);
  await page.reload();
  await follow("Maps");
  await guess.waitFor();
  // The list-only Canada quiz can already be network-idle before React
  // commits the switch back to Flags.
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url() === endpoint &&
        response.request().postDataJSON().properties.$pathname ===
          "/flags/canada/",
    ),
    follow("Flags"),
  ]);
  await checkEvents("$pageview", "game_ready", "$pageview", "$pageview");
  assert.deepEqual(
    events.map((e) => e.properties.game),
    ["flags", "flags", "map", "flags"],
  );
  assert.deepEqual(viewed(), [
    "/flags/canada/",
    "/maps/canada/",
    "/flags/canada/",
  ]);
  events.length = 0;
  await follow("Capitals");
  await click("Type");
  await wrong();
  await finish();
  await checkEvents("$pageview", start, end);
  assert.deepEqual(viewed(), ["/capitals/canada/"]);
  assert.ok(events.every((event) => event.properties.game === "capitals"));
  assert.ok(!JSON.stringify(events).includes("never-send"));
  events.length = 0;
  // Ordinary changes sync between tabs, including switches already on screen.
  const other = await context.newPage();
  await other.goto(origin + "/maps/canada/?view=list");
  await other.getByRole("button", { name: "Privacy", exact: true }).click();
  const otherSwitch = other.getByRole("checkbox", { name: "Usage analytics" });
  await other.waitForLoadState("networkidle");
  await checkEvents("$pageview", "game_ready");
  events.length = 0;
  await click("Privacy");
  await sharing.click();
  await otherSwitch.and(other.locator(":not(:checked)")).waitFor();
  await otherSwitch.click();
  await sharing.and(page.locator(":checked")).waitFor();
  await click("Close privacy");
  await other.close();
  await checkEvents();

  // Simulate readable storage that rejects just the opt-out write.
  await page.addInitScript(() => {
    const failure = new URLSearchParams(location.search).get("fail");
    if (!failure) return;
    if (failure === "read") {
      Object.defineProperty(window, "sessionStorage", {
        get() {
          throw new DOMException("Blocked", "SecurityError");
        },
      });
      return;
    }
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (
        key === "which.place.analytics" &&
        (this === localStorage || failure === "both")
      )
        throw new DOMException("Full", "QuotaExceededError");
      write.call(this, key, value);
    };
  });
  const sessionChoice = () =>
    page.evaluate(() => sessionStorage.getItem("which.place.analytics"));
  for (const menu of ["Privacy", "Round options"]) {
    await page.goto(origin + "/flags/world/?fail=local");
    await checkEvents("$pageview", "game_ready");
    events.length = 0;
    await click(menu);
    await sharing.click();
    assert.equal(await preference(), null);
    assert.equal(await sessionChoice(), "off");
    const warning = page.getByRole("dialog").getByRole("status");
    assert.match(await warning.innerText(), /this tab only/);
    await click(menu === "Privacy" ? "Close privacy" : "Close");
    await follow("Maps");
    await guess.waitFor();
    await checkEvents();
    await page.reload();
    await guess.fill("Canada");
    await finish();
    await checkEvents();
    assert.equal((await latestRun()).found, 1);
    await click("Close list");
    await click(menu === "Privacy" ? "Round options" : "Privacy");
    assert.equal(await sharing.isChecked(), false);
    assert.match(await warning.innerText(), /this tab only/);
    await sharing.click();
    assert.equal(await sessionChoice(), null);
    assert.ok(await sharing.isChecked());
    await checkEvents(); // Enabling never replays earlier events.
    await page.reload();
    await checkEvents("$pageview", "game_ready");
    events.length = 0;
  }

  await page.goto(origin + "/flags/world/?fail=both");
  await checkEvents("$pageview", "game_ready");
  events.length = 0;
  await click("Privacy");
  await sharing.click();
  await click("Close privacy");
  await click("Round options");
  assert.equal(await sharing.isChecked(), false);
  assert.match(await page.getByRole("dialog").innerText(), /reload/);
  await click("Close");
  await click("Skip");
  await checkEvents();

  await page.goto(origin + "/flags/world/?fail=read");
  await click("Privacy");
  assert.equal(await sharing.isChecked(), false);
  assert.ok(await sharing.isDisabled());
  await checkEvents();

  await page.addInitScript(() => {
    const params = new URLSearchParams(location.search);
    if (params.has("gpc"))
      Object.defineProperty(navigator, "globalPrivacyControl", { value: true });
    if (params.has("dnt"))
      Object.defineProperty(navigator, "doNotTrack", { value: "1" });
    if (params.has("storageBlocked"))
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("Storage unavailable", "SecurityError");
        },
      });
  });
  await page.goto(origin + "/?storageBlocked#flags");
  await click("Skip");
  await checkEvents();
  for (const url of [fork + "/#flags", origin + "/?debug=true#flags"]) {
    await page.goto(url);
    await click("Skip");
    await click("Round options");
    assert.equal(await sharing.count(), 0);
    await click("Close");
    await click("Privacy");
    const privacy = page.getByRole("dialog", { name: "Privacy" });
    assert.equal(
      (await privacy.innerText()).includes("GitHub Pages"),
      new URL(url).origin === origin,
    );
    await checkEvents();
  }
  await page.setViewportSize({ width: 375, height: 600 });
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
    const explanation = await page.locator(`[id="${info}"]`).innerText();
    assert.ok(explanation.includes(reason));
    assert.match(explanation, /PostHog reports are off/);
    await click("Close");
    assert.ok((await openPrivacy()).includes(reason));
    assert.ok(await sharing.isDisabled());
    await checkEvents();
  }
  console.log(
    "Verified page views for each address, rounds, retries, payloads, opt-out, privacy signals and origin checks.",
  );
} finally {
  await browser?.close();
  await rm(outDir, { recursive: true, force: true });
}
