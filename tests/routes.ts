import type { metadata } from "../src/navigation/site.ts";
declare global {
  interface Window {
    stayed?: boolean;
  }
}
import type { Browser } from "playwright";
import assert from "node:assert/strict";
import { checkCredits } from "./credits.ts";
import { home, pages, site, zone } from "./expected-pages.ts";

// Everything a document's head says about its page. Given HTML, read that
// instead of the live document.
function headOf(html = "") {
  const doc = html
    ? new DOMParser().parseFromString(html, "text/html")
    : document;
  const tags: Record<string, string> = {};
  for (const tag of doc.head.querySelectorAll<HTMLMetaElement>(
    "meta[name], meta[property]",
  ))
    tags[tag.getAttribute("name") ?? tag.getAttribute("property")!] =
      tag.content;
  return {
    title: doc.title,
    canonical: doc.querySelector('link[rel="canonical"]')!.getAttribute("href"),
    tags,
    structured: JSON.parse(
      doc.querySelector('script[type="application/ld+json"]')!.textContent!,
    ) as ReturnType<typeof metadata>["structured"],
  };
}

// Open every page directly, then move between them the way a player would.
export async function checkRoutes(browser: Browser, url: string) {
  const origin = url.replace(/\/$/, "");
  const context = await browser.newContext({
    timezoneId: zone,
    viewport: { width: 1280, height: 800 },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const requests: string[] = [];
  page.on("request", (r) => requests.push(new URL(r.url()).pathname));
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  // The home page's welcome repeats a few of these names.
  const welcome = page.locator(".welcome");
  const link = (name: string) =>
    page
      .getByRole("link", { name, exact: true })
      .and(page.locator("a:not(.welcome a)"));
  const guess = page.locator("#guess:enabled");
  const flagChoices = page.locator(
    ".flag-grid button:enabled, .flag-form input",
  );
  const address = () => page.url().slice(origin.length);
  const canonical = () =>
    page.locator('link[rel="canonical"]').getAttribute("href");
  const shown = () => page.locator(".mode-switch strong").innerText();
  const ready = (game: string) =>
    (game !== "maps" ? flagChoices.first() : guess).waitFor();
  const at = async (path: string, game: string, name: string) => {
    await page.waitForURL(origin + path);
    // A map loads after the address changes.
    await page
      .locator(".mode-switch:enabled strong")
      .getByText(name, { exact: true })
      .waitFor();
    await ready(game);
    // The head follows the address a moment later, when React commits.
    await page
      .locator(
        `link[rel="canonical"][href="${site + path.replace(/\?.*/, "")}"]`,
      )
      .waitFor({ state: "attached" });
  };

  // What the About panel holds, open or not.
  const about = page.locator("dialog.about");
  const described = async (path: string) => {
    const head = await page.evaluate(headOf, "");
    assert.deepEqual(head, heads.get(path), path);
    assert.equal(head.canonical, site + path, path);
    assert.equal(head.tags["og:url"], site + path, path);
    assert.equal(head.structured["@graph"][1].url, site + path, path);
    assert.equal(
      await about.locator("p").first().textContent(),
      head.tags.description,
      path,
    );
    assert.equal(
      await about.locator("h2").first().textContent(),
      await page.locator("h1").textContent(),
      path,
    );
    assert.deepEqual(
      await about
        .locator("nav a")
        .evaluateAll((links) => links.map((a) => a.getAttribute("href"))),
      pages.map((other) => other.path),
      path,
    );
    // The home page is none of the quizzes it lists.
    assert.deepEqual(
      await about
        .locator('a[aria-current="page"]')
        .evaluateAll((links) => links.map((a) => a.getAttribute("href"))),
      path === home.path ? [] : [path],
    );
    assert.equal(await welcome.count(), path === home.path ? 1 : 0, path);
  };

  const titles = new Set<string>();
  const heads = new Map<string, ReturnType<typeof headOf>>();
  for (const { path, game, name, total } of [home, ...pages]) {
    requests.length = 0;
    const response = await page.goto(origin + path);
    assert.equal(response?.status(), 200, path);
    await ready(game);
    assert.equal(await shown(), name, path);
    const switcher = page.getByRole("group", { name: "Game", exact: true });
    assert.equal(
      await switcher.locator("[aria-current]").getAttribute("aria-label"),
      game[0].toUpperCase() + game.slice(1),
      path,
    );
    const region = path === "/" ? "us-states" : path.split("/")[2];
    for (const other of ["maps", "flags", "capitals"]) {
      const target =
        "/" +
        other +
        "/" +
        (region === "canada-provinces" ? "canada" : region) +
        "/";
      if (other === game) continue;
      const control = switcher.locator(
        '[aria-label="' + other[0].toUpperCase() + other.slice(1) + '"]',
      );
      if (pages.some((entry) => entry.path === target))
        assert.equal(await control.getAttribute("href"), target, path);
      else
        assert.equal(
          await control.getAttribute("aria-haspopup"),
          "dialog",
          path,
        );
    }
    assert.equal(await page.locator("#intro").count(), 0, path);
    assert.equal(await page.locator("h1").count(), 1, path);
    titles.add(await page.title());
    // The game leaves the head as the HTML had it, and keeps the page's
    // description and its links to every quiz in the document.
    const built = await context.request.get(origin + path);
    heads.set(path, await page.evaluate(headOf, await built.text()));
    await described(path);
    // The game fills the window. Nothing was added below it.
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollHeight <= innerHeight,
      ),
      path,
    );
    if (game !== "maps") {
      assert.match(
        await page.locator(".flag-stats").innerText(),
        new RegExp("/ " + total + "(?!\\d)"),
        path,
      );
      await page.waitForLoadState("networkidle");
      // A card quiz loads no map code, map data or terrain.
      assert.deepEqual(
        requests.filter((r) =>
          /terrain|earth|flat-map|map-game|(states|countries)-\d+m/.test(r),
        ),
        [],
        path,
      );
    } else {
      assert.match(
        (await page.locator(".score").textContent()) ?? "",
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
  assert.equal(titles.size, pages.length + 1);

  // The pickers are links, and following one keeps the page loaded.
  await page.goto(origin + "/");
  await ready("maps");
  await page.evaluate(() => (window.stayed = true));
  await button("Choose game").click();
  assert.equal(await link("Africa").getAttribute("href"), "/maps/africa/");
  assert.equal(
    await link("United States").getAttribute("href"),
    "/maps/us-states/",
  );
  await link("Africa").click();
  await at("/maps/africa/", "maps", "Africa");
  assert.match(await page.title(), /^Africa Map Quiz/);
  await button("Choose game").click();
  assert.equal(await link("Africa").getAttribute("aria-current"), "page");
  await button("Practice").click();
  await link("Europe").click();
  await at("/maps/europe/?mode=practice", "maps", "Europe");

  // Back and Forward reuse existing entries without reloading the game.
  const mapEntries = await page.evaluate(() => history.length);
  await page.goBack();
  await at("/maps/africa/?mode=practice", "maps", "Africa");
  await page.goBack();
  await at("/?mode=practice", "maps", "US States");
  await page.goForward();
  await at("/maps/africa/?mode=practice", "maps", "Africa");
  assert.equal(await page.evaluate(() => history.length), mapEntries);

  // Leaving a round in progress asks first, whichever way the player leaves.
  await guess.fill("Kenya");
  assert.match((await page.locator(".score").textContent()) ?? "", /1\/54/);
  await page.goBack();
  const changeDialog = page.getByRole("dialog", { name: "Change game?" });
  await changeDialog.waitFor();
  // A second history traversal can cancel the pending change itself.
  await page.goForward();
  await changeDialog.waitFor({ state: "hidden" });
  await at("/maps/africa/?mode=practice", "maps", "Africa");
  assert.match((await page.locator(".score").textContent()) ?? "", /1\/54/);
  await page.goBack();
  await changeDialog.waitFor();
  await button("Cancel").click();
  await at("/maps/africa/?mode=practice", "maps", "Africa");
  assert.match((await page.locator(".score").textContent()) ?? "", /1\/54/);
  await link("Flags").click();
  await button("Cancel").click();
  assert.equal(address(), "/maps/africa/?mode=practice");
  await page.goBack();
  await button("Change game").click();
  await at("/?mode=practice", "maps", "US States");
  assert.match((await page.locator(".score").textContent()) ?? "", /0\/50/);

  // Switching games follows the home region and carries only practice.
  assert.equal(
    await link("Flags").getAttribute("href"),
    "/flags/us-states/?mode=practice",
  );
  await link("Flags").click();
  await at("/flags/us-states/?mode=practice", "flags", "US state flags");
  assert.match(await page.title(), /^US State Flags Quiz/);
  await button("Type").click();
  await page.waitForURL(origin + "/flags/us-states/?mode=practice&style=type");
  await button("Choose flag set").click();
  await page.getByRole("link", { name: "Canada" }).click();
  await at(
    "/flags/canada/?mode=practice&style=type",
    "flags",
    "Flags of Canada",
  );
  await page.locator(".flag-form input").fill("x");
  await page.goBack();
  await button("Cancel").click();
  await at(
    "/flags/canada/?mode=practice&style=type",
    "flags",
    "Flags of Canada",
  );
  await page.goBack();
  await button("Change game").click();
  await at(
    "/flags/us-states/?mode=practice&style=type",
    "flags",
    "US state flags",
  );
  await page.locator(".flag-form input").waitFor();
  await link("Maps").click();
  await at("/maps/us-states/?mode=practice", "maps", "US States");
  assert.equal(await page.evaluate(() => window.stayed), true);

  // Refusing to leave returns to the same history entry: its settings stay in
  // the address and the pages after it can still be reached with Forward.
  const flagSet = async (name: string) => {
    await button("Choose flag set").click();
    await page.locator(".picker .maps a").filter({ hasText: name }).click();
  };
  await page.goto(origin + "/maps/world/");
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
  await changeDialog.waitFor();
  await page.goForward();
  await changeDialog.waitFor({ state: "hidden" });
  await at("/flags/africa/?style=type", "flags", "Flags of Africa");
  assert.equal(await page.locator(".flag-form input").inputValue(), "x");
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
  await at("/maps/europe/", "maps", "Europe");

  // Same region across games, including the list-only Canada quiz.
  await page.goto(origin + "/maps/canada/?mode=practice");
  await link("Flags").click();
  await at("/flags/canada/?mode=practice", "flags", "Flags of Canada");
  await link("Capitals").click();
  await at("/capitals/canada/?mode=practice", "capitals", "Capitals of Canada");
  await link("Maps").click();
  await at("/maps/canada/?mode=practice", "maps", "Canada");

  // A scope with no exact match leaves the current round in place until approved.
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto(origin + "/flags/world/");
  await button("Choose flag set").click();
  const provinces = page.getByRole("link", { name: "Canada" });
  const panel = page.locator(".picker .maps");
  for (const [name, count] of [
    ["World", "194 countries"],
    ["North America", "23 countries"],
    ["Canada", "10 provinces"],
    ["United States", "50 states"],
  ]) {
    const row = panel.getByRole("link", { name, exact: true });
    assert.equal(await row.locator("small").innerText(), count);
    assert.equal(await row.getAttribute("aria-description"), count);
  }
  const box = await panel.boundingBox();
  const row = await provinces.boundingBox();
  assert.ok(box && row && row.y + row.height <= box.y + box.height);
  assert.deepEqual(
    await panel
      .locator("a")
      .evaluateAll((links) => links.map((a) => a.getAttribute("href"))),
    [
      "world",
      "africa",
      "asia",
      "europe",
      "north-america",
      "canada",
      "us-states",
      "south-america",
      "oceania",
    ].map((slug) => "/flags/" + slug + "/"),
  );
  await provinces.click();
  await at("/flags/canada/", "flags", "Flags of Canada");
  await page.goto(origin + "/flags/canada-provinces/");
  await button("Type").click();
  const answer = page.getByRole("textbox", { name: "Name the province" });
  await answer.fill("Que");
  await link("Flags").click();
  await link("Capitals").click();
  await button("Cancel").click();
  assert.equal(address(), "/flags/canada-provinces/?style=type");
  assert.equal(await answer.inputValue(), "Que");
  await link("Maps").click();
  await button("Change game").click();
  await at("/maps/canada/", "maps", "Canada");
  await page.goto(origin + "/capitals/us-territories/");
  await button("Flags").click();
  await page.keyboard.press("Escape");
  assert.equal(address(), "/capitals/us-territories/");
  await button("Flags").click();
  await link("Flags of Europe").click();
  await at("/flags/europe/", "flags", "Flags of Europe");
  await page.setViewportSize({ width: 1280, height: 800 });

  // The About panel says what the page is and links to every quiz. Moving
  // between pages inside the app leaves the head as that page's HTML has it.
  await page.goto(origin + "/flags/canada/");
  await ready("flags");
  await checkCredits(page);
  await page.evaluate(() => (window.stayed = true));
  for (const { path, game, name } of pages) {
    await button("About").click();
    await about.getByRole("navigation", { name: "All quizzes" }).waitFor();
    assert.ok(await about.locator("p").first().isVisible());
    await about.locator(`a[href="${path}"]`).click();
    await at(path, game, name);
    assert.equal(await about.isVisible(), false);
    await described(path);
  }
  for (const { path, game, name } of pages.slice(-4, -1).reverse()) {
    await page.goBack();
    await at(path, game, name);
    await described(path);
  }
  assert.equal(await page.evaluate(() => window.stayed), true);

  // A link in the panel asks before it leaves a round in progress.
  await about.evaluate((dialog: HTMLDialogElement) => dialog.showModal());
  await about.locator('a[href="/maps/europe/"]').click();
  await at("/maps/europe/", "maps", "Europe");
  await guess.fill("France");
  assert.match((await page.locator(".score").textContent()) ?? "", /1\/45/);
  await button("About").click();
  await about.locator('a[href="/flags/asia/"]').click();
  await button("Cancel").click();
  assert.equal(address(), "/maps/europe/");
  assert.match((await page.locator(".score").textContent()) ?? "", /1\/45/);
  await described("/maps/europe/");
  await button("About").click();
  await about.locator('a[href="/flags/asia/"]').click();
  await button("Change game").click();
  await at("/flags/asia/", "flags", "Flags of Asia");
  await described("/flags/asia/");
  await page.goBack();
  await at("/maps/europe/", "maps", "Europe");

  // The home page and the US States map are two pages, also when the home
  // page opens that map.
  await page.goto(origin + "/maps/us-states/?mode=practice");
  await at("/maps/us-states/?mode=practice", "maps", "US States");
  await described("/maps/us-states/");
  await link("Flags").click();
  await at("/flags/us-states/?mode=practice", "flags", "US state flags");
  await link("Maps").click();
  await at("/maps/us-states/?mode=practice", "maps", "US States");
  await page.goto(origin + "/");
  await at("/", "maps", "US States");
  await described("/");
  await button("Choose game").click();
  await link("World").click();
  await at("/maps/world/", "maps", "World");
  await button("Choose game").click();
  await link("United States").click();
  await at("/maps/us-states/", "maps", "US States");
  await described("/maps/us-states/");
  await page.goBack();
  await page.goBack();
  await at("/", "maps", "US States");
  await described("/");
  await about.evaluate((dialog: HTMLDialogElement) => dialog.showModal());
  await about.locator('a[href="/maps/us-states/"]').click();
  await at("/maps/us-states/", "maps", "US States");
  await described("/maps/us-states/");

  // The home page says what the site is and offers a few other quizzes,
  // until the first answer.
  await page.goto(origin + "/");
  await ready("maps");
  assert.equal(
    await welcome.locator("strong").innerText(),
    await page.locator("h1").textContent(),
  );
  assert.match(await welcome.innerText(), /Start with the US States map/);
  assert.deepEqual(
    await welcome
      .locator("a")
      .evaluateAll((links) => links.map((a) => a.getAttribute("href"))),
    [
      "/maps/world/",
      "/maps/europe/",
      "/maps/asia/",
      "/flags/us-states/",
      "/capitals/us-states/",
    ],
  );
  await welcome.getByRole("link", { name: "Europe" }).click();
  await at("/maps/europe/", "maps", "Europe");
  assert.equal(await welcome.count(), 0);
  await page.goBack();
  await at("/", "maps", "US States");
  await welcome.getByRole("link", { name: "Flags" }).click();
  await at("/flags/us-states/", "flags", "US state flags");
  await page.goBack();
  await at("/", "maps", "US States");
  assert.ok(await welcome.isVisible());
  await guess.fill("Texas");
  await welcome.waitFor({ state: "hidden" });
  assert.equal(await welcome.locator("a").first().isVisible(), false);
  await button("Round options").click();
  await button("Reset").click();
  await button("Reset round").click();
  assert.match((await page.locator(".score").textContent()) ?? "", /0\/50/);
  assert.equal(await welcome.isVisible(), false);

  // Typing a fragment creates an entry without an app index. Refusing it
  // must keep the current game playable even though we can't compute a delta.
  await guess.fill("Texas");
  await guess.fill("Ala");
  await page.evaluate(() => {
    location.hash = "flags";
  });
  await changeDialog.waitFor();
  assert.equal(await page.evaluate(() => history.state?.index), undefined);
  await button("Cancel").click();
  await at("/", "maps", "US States");
  assert.equal(await guess.inputValue(), "Ala");
  assert.equal(await page.evaluate(() => typeof history.state.index), "number");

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

  // The footer keeps its four items on one line at every phone width.
  for (const path of ["/", "/flags/world/"]) {
    await page.goto(origin + path);
    await page.locator(".site-footer").waitFor();
    await page.evaluate(() => document.fonts.ready);
    for (let width = 320; width <= 450; width++) {
      await page.setViewportSize({ width, height: 800 });
      const fits = await page.evaluate(() => {
        const footer = document.querySelector(".site-footer")!;
        const edge = footer.getBoundingClientRect();
        const items = [...footer.children].map((item) =>
          item.getBoundingClientRect(),
        );
        return (
          document.documentElement.scrollWidth <= innerWidth &&
          items.every(
            (item, i) =>
              item.height <= 34 &&
              item.left >= edge.left - 0.5 &&
              item.right <= edge.right + 0.5 &&
              (!i || item.left >= items[i - 1].right + 3),
          )
        );
      });
      assert.ok(fits, `The footer does not fit at ${width}px on ${path}`);
    }
  }
  await page.setViewportSize({ width: 1280, height: 800 });

  const missing = await page.goto(origin + "/maps/atlantis/");
  assert.equal(missing?.status(), 404);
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
    pages.length,
  );
  assert.equal(
    await reader
      .getByRole("link", { name: "US States", exact: true })
      .getAttribute("href"),
    "/maps/us-states/",
  );
  await reader.getByRole("link", { name: "Europe", exact: true }).click();
  await reader.waitForURL(origin + "/maps/europe/");
  assert.equal(await reader.locator("h1").innerText(), "Europe Map Quiz");
  await reader.getByRole("link", { name: "Flags", exact: true }).click();
  await reader.getByRole("link", { name: "Maps", exact: true }).click();
  await reader.waitForURL(origin + "/maps/europe/");
  await reader.getByRole("link", { name: "Home", exact: true }).click();
  await reader.waitForURL(origin + "/");
  assert.equal(await reader.locator("h1").innerText(), "Geography quizzes");
  await plain.close();

  // A first visit opens the map for the visitor's time zone, and later ones
  // the map played last. The address and the head stay the home page's.
  const run = (modeId: string) => ({
    id: modeId,
    finishedAt: Date.now(),
    modeId,
    kind: "practice",
    total: 10,
    found: 1,
    bonus: 0,
    revealed: 0,
    elapsedMs: null,
  });
  for (const [timezoneId, name, total, played] of [
    ["Europe/Amsterdam", "Europe", 45, ["continent-asia", "Asia"]],
    ["Asia/Tokyo", "Asia", 46, ["flags-world-match", "Asia"]],
    ["America/Sao_Paulo", "South America", 12],
    ["America/Toronto", "North America", 23],
    ["Australia/Sydney", "Oceania", 14],
    ["Africa/Lagos", "Africa", 54],
    ["UTC", "World", 194, ["usa-states", "US States"]],
  ] as const) {
    const abroad = await browser.newContext({
      timezoneId,
      reducedMotion: "reduce",
    });
    const visit = await abroad.newPage();
    visit.setDefaultTimeout(12000);
    const opened = async (name: string) => {
      await visit
        .locator(".mode-switch:enabled strong")
        .getByText(name, { exact: true })
        .waitFor();
      await visit.locator("#guess:enabled").waitFor();
      assert.equal(visit.url(), origin + "/", timezoneId);
      assert.deepEqual(await visit.evaluate(headOf, ""), heads.get("/"));
    };
    await visit.goto(origin + "/");
    await opened(name);
    assert.match(
      (await visit.locator(".score").textContent()) ?? "",
      new RegExp("0/" + total + "(?!\\d)"),
    );
    assert.match(
      await visit.locator(".welcome").innerText(),
      new RegExp(`Start with the ${name} map`),
    );
    if (played) {
      await visit.evaluate(
        (runs) =>
          localStorage.setItem("which.place.runs.v1", JSON.stringify(runs)),
        [run(played[0])],
      );
      await visit.reload();
      await opened(played[1]);
    }
    await abroad.close();
  }
}
