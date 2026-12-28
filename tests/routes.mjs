import assert from "node:assert/strict";
import { pages, site } from "./expected-pages.mjs";

// Open every page directly, then move between them the way a player would.
export async function checkRoutes(browser, url) {
  const origin = url.replace(/\/$/, "");
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const requests = [];
  page.on("request", (r) => requests.push(new URL(r.url()).pathname));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const link = (name) => page.getByRole("link", { name, exact: true });
  const guess = page.locator("#guess:enabled");
  const flagChoices = page.locator(
    ".flag-grid button:enabled, .flag-form input",
  );
  const address = () => page.url().slice(origin.length);
  const canonical = () =>
    page.locator('link[rel="canonical"]').getAttribute("href");
  const shown = () => page.locator(".mode-switch strong").innerText();
  const ready = (game) =>
    (game === "flags" ? flagChoices.first() : guess).waitFor();
  const at = async (path, game, name) => {
    await page.waitForURL(origin + path);
    // A map loads after the address changes.
    await page
      .locator(".mode-switch:enabled strong")
      .getByText(name, { exact: true })
      .waitFor();
    await ready(game);
    assert.equal(await canonical(), site + path.replace(/\?.*/, ""));
  };

  const titles = new Set();
  for (const { path, game, name, total } of pages) {
    requests.length = 0;
    const response = await page.goto(origin + path);
    assert.equal(response.status(), 200, path);
    await ready(game);
    assert.equal(await shown(), name, path);
    assert.equal(await page.locator("#intro").count(), 0, path);
    assert.equal(await page.locator("h1").count(), 1, path);
    titles.add(await page.title());
    if (game === "flags") {
      assert.match(
        await page.locator(".flag-stats").innerText(),
        new RegExp("/ " + total + "(?!\\d)"),
        path,
      );
      await page.waitForLoadState("networkidle");
      // A flag quiz loads no map code, map data or terrain.
      assert.deepEqual(
        requests.filter((r) =>
          /terrain|earth|flat-map|map-game|(states|countries)-\d+m/.test(r),
        ),
        [],
        path,
      );
    } else {
      assert.match(
        await page.locator(".score").textContent(),
        new RegExp("0/" + total + "(?!\\d)"),
        path,
      );
      assert.deepEqual(
        requests.filter(
          (r) => /\.svg$|flags\./.test(r) && r !== "/favicon.svg",
        ),
        [],
        path,
      );
    }
    // A reload returns to the same game.
    if (path.endsWith("/africa/")) {
      await page.reload();
      await ready(game);
      assert.equal(await shown(), name);
    }
  }
  assert.equal(titles.size, pages.length);

  // The pickers are links, and following one keeps the page loaded.
  await page.goto(origin + "/");
  await ready("maps");
  await page.evaluate(() => (window.stayed = true));
  await button("Choose game").click();
  assert.equal(await link("Africa").getAttribute("href"), "/maps/africa/");
  await link("Africa").click();
  await at("/maps/africa/", "maps", "Africa");
  assert.match(await page.title(), /^Africa Map Quiz/);
  await button("Choose game").click();
  assert.equal(await link("Africa").getAttribute("aria-current"), "page");
  await button("Practice").click();
  await link("Europe").click();
  await at("/maps/europe/?mode=practice", "maps", "Europe");

  // Back and Forward change the game without a reload.
  await page.goBack();
  await at("/maps/africa/?mode=practice", "maps", "Africa");
  await page.goBack();
  await at("/?mode=practice", "maps", "US States");
  await page.goForward();
  await at("/maps/africa/?mode=practice", "maps", "Africa");

  // Leaving a round in progress asks first, whichever way the player leaves.
  await guess.fill("Kenya");
  assert.match(await page.locator(".score").textContent(), /1\/54/);
  await page.goBack();
  await page.getByRole("dialog", { name: "Change game?" }).waitFor();
  await button("Cancel").click();
  await at("/maps/africa/?mode=practice", "maps", "Africa");
  assert.match(await page.locator(".score").textContent(), /1\/54/);
  await link("Flags").click();
  await button("Cancel").click();
  assert.equal(address(), "/maps/africa/?mode=practice");
  await page.goBack();
  await button("Change game").click();
  await at("/?mode=practice", "maps", "US States");
  assert.match(await page.locator(".score").textContent(), /0\/50/);

  // Switching games drops the other game's settings from the address.
  await link("Flags").click();
  await at("/flags/world/", "flags", "World flags");
  assert.match(await page.title(), /^World Flags Quiz/);
  await button("Type").click();
  await page.waitForURL(origin + "/flags/world/?style=type");
  await button("Choose flag set").click();
  await page.locator(".picker .maps a").filter({ hasText: "Canada" }).click();
  await at("/flags/canada/?style=type", "flags", "Flags of Canada");
  await page.locator(".flag-form input").fill("x");
  await page.goBack();
  await button("Cancel").click();
  await at("/flags/canada/?style=type", "flags", "Flags of Canada");
  await page.goBack();
  await button("Change game").click();
  await at("/flags/world/?style=type", "flags", "World flags");
  await page.locator(".flag-form input").waitFor();
  await link("Maps").click();
  await at("/", "maps", "US States");
  assert.equal(await page.evaluate(() => window.stayed), true);

  // Refusing to leave returns to the same history entry: its settings stay in
  // the address and the pages after it can still be reached with Forward.
  const flagSet = async (name) => {
    await button("Choose flag set").click();
    await page.locator(".picker .maps a").filter({ hasText: name }).click();
  };
  await link("Flags").click();
  await at("/flags/world/", "flags", "World flags");
  await flagSet("Africa");
  await at("/flags/africa/", "flags", "Flags of Africa");
  await flagSet("Europe");
  await at("/flags/europe/", "flags", "Flags of Europe");
  await page.goBack();
  await at("/flags/africa/", "flags", "Flags of Africa");
  await button("Type").click();
  await page.waitForURL(origin + "/flags/africa/?style=type");
  await page.locator(".flag-form input").fill("x");
  const entries = await page.evaluate(() => history.length);
  await page.goBack();
  await button("Cancel").click();
  await at("/flags/africa/?style=type", "flags", "Flags of Africa");
  assert.equal(await page.locator(".flag-form input").inputValue(), "x");
  assert.equal(await page.evaluate(() => history.length), entries);
  await page.reload();
  await at("/flags/africa/?style=type", "flags", "Flags of Africa");
  await page.locator(".flag-form input").fill("x");
  await page.goForward();
  await button("Cancel").click();
  await at("/flags/africa/?style=type", "flags", "Flags of Africa");
  await page.goForward();
  await button("Change game").click();
  await at("/flags/europe/?style=type", "flags", "Flags of Europe");
  await link("Maps").click();
  await at("/", "maps", "US States");

  // A shared link opens with its settings, and the canonical URL stays clean.
  await page.goto(origin + "/flags/europe/?style=type&mode=practice");
  await page.locator(".flag-form input").waitFor();
  assert.equal(await shown(), "Flags of Europe");
  assert.equal(await page.locator(".mode-switch span").innerText(), "Practice");
  assert.equal(await canonical(), site + "/flags/europe/");
  await page.goto(origin + "/maps/oceania/?view=flat&mode=practice&ref=friend");
  await guess.waitFor();
  await page.locator(".flat-map canvas").first().waitFor();
  assert.equal(await page.locator(".mode-switch span").innerText(), "Practice");
  assert.equal(
    await page.evaluate(() => localStorage.getItem("which.place.mapView")),
    null,
  );
  await button("Choose game").click();
  await button("Timed").click();
  await link("Asia").click();
  // Parameters the game does not own stay in the address.
  await at("/maps/asia/?ref=friend&view=flat", "maps", "Asia");

  // Old links and addresses without a trailing slash still arrive.
  await page.goto(origin + "/?debug=true#flags");
  await at("/flags/world/?debug=true", "flags", "World flags");
  await page.goto(origin + "/#flags");
  await at("/flags/world/", "flags", "World flags");
  await page.goto(origin + "/flags/asia");
  await at("/flags/asia/", "flags", "Flags of Asia");

  const missing = await page.goto(origin + "/maps/atlantis/");
  assert.equal(missing.status(), 404);
  assert.equal(await page.locator("h1").innerText(), "Page not found");
  await link("World flags").click();
  await at("/flags/world/", "flags", "World flags");
  assert.deepEqual(errors, []);
  await context.close();

  // Without JavaScript every page still says what it is and links onward.
  const plain = await browser.newContext({ javaScriptEnabled: false });
  const reader = await plain.newPage();
  await reader.goto(origin + "/flags/africa/");
  assert.equal(await reader.locator("h1").innerText(), "Flags of Africa Quiz");
  assert.ok(await reader.getByText("all 54 countries in Africa").isVisible());
  assert.match(
    await reader.locator("#intro").innerText(),
    /Turn on JavaScript to play\./,
  );
  assert.equal(
    await reader.getByRole("navigation").getByRole("link").count(),
    pages.length - 1,
  );
  await reader.getByRole("link", { name: "Europe", exact: true }).click();
  await reader.waitForURL(origin + "/maps/europe/");
  assert.equal(await reader.locator("h1").innerText(), "Europe Map Quiz");
  await plain.close();
}
