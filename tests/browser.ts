import { savedRuns } from "./saved-runs.ts";
import { checkMapSelection } from "./map-selection.ts";
import { checkAnswerList } from "./answer-list.ts";
import { checkBonuses } from "./bonuses.ts";
import { chromium } from "playwright";
import { checkCapitals } from "./capitals.ts";
import { checkFlags } from "./flags.ts";
import { checkHistory } from "./history.ts";
import { checkLeaving } from "./leaving.ts";
import { checkMapKeyboard } from "./map-keyboard.ts";
import { checkGestures } from "./gestures.ts";
import { checkRoutes } from "./routes.ts";
import { serve } from "./static-server.ts";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { zone } from "./expected-pages.ts";

declare global {
  interface Window {
    focusedWhenEnabled: boolean;
    terrainUploads: number[];
  }
}

const server = await serve(resolve("dist"));
let browser;
try {
  const url = server.url + "/";
  browser = await chromium.launch({
    channel: process.env.BROWSER || "chrome",
    args: ["--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage({
    timezoneId: zone,
    viewport: { width: 1280, height: 800 },
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(12000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const tiles: string[] = [];
  page.on("response", (r) => {
    if (r.url().includes("/terrain/")) tiles.push(new URL(r.url()).pathname);
    if (!r.ok() || !r.url().startsWith(url)) errors.push(r.url());
  });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  // Each game in the picker is a link to its own page.
  // The home page's welcome repeats a few of the picker's names.
  const game = (name: string) =>
    page.getByRole("dialog").getByRole("link", { name, exact: true });
  const guess = page.locator("#guess");
  const status = page.locator(".guess-overlay p");
  const select = async (id: string) => {
    await button("Choose game").click();
    await game(id).click();
    if (await button("Change game").isVisible())
      await button("Change game").click();
    await page.waitForSelector("#guess:enabled");
    await page.locator(".mode-switch:not(:disabled)").waitFor();
  };
  // Verify the preview actually reaches WebGL before the full image arrives.
  await page.addInitScript(() => {
    // Sample the first enabled commit. Waiting for a locator can miss a
    // frame where the field looks ready but typing still goes to the body.
    const observer = new MutationObserver(() => {
      const input = document.querySelector("#guess:enabled");
      if (!input) return;
      window.focusedWhenEnabled = document.activeElement === input;
      observer.disconnect();
    });
    observer.observe(document, {
      subtree: true,
      childList: true,
      attributeFilter: ["disabled"],
    });
    window.terrainUploads = [];
    const gl = WebGL2RenderingContext.prototype;
    for (const method of ["texImage2D", "texSubImage2D"] as const) {
      const upload = gl[method];
      Object.defineProperty(gl, method, {
        value: function (this: WebGL2RenderingContext, ...args: unknown[]) {
          const image = args.at(-1);
          if (
            image instanceof HTMLImageElement &&
            image.src.includes("/terrain/")
          )
            window.terrainUploads.push(image.naturalWidth);
          if (image instanceof ImageBitmap)
            window.terrainUploads.push(image.width);
          return Reflect.apply(upload, this, args);
        },
      });
    }
  });
  const { promise: imageGate, resolve: releaseImage } =
    Promise.withResolvers<void>();
  await page.route("**/terrain/atlas.webp", async (route) => {
    await imageGate;
    await route.continue();
  });
  try {
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.terrainUploads.includes(1024));
    await page.waitForSelector("#guess:enabled");
    assert.equal(await page.evaluate(() => window.focusedWhenEnabled), true);
    await page.keyboard.press("t");
    assert.equal(await guess.inputValue(), "t");
    await guess.fill("");
    assert.equal(await guess.getAttribute("autocomplete"), "off");
    assert.equal(await guess.getAttribute("data-1p-ignore"), "true");
    assert.ok(tiles.includes("/terrain/preview.webp"));
    assert.ok(!tiles.includes("/terrain/atlas.webp"));
  } finally {
    releaseImage();
  }
  await page.waitForFunction(() => window.terrainUploads.includes(4096));
  await page.waitForLoadState("networkidle");
  assert.deepEqual(tiles.sort(), [
    "/terrain/atlas.webp",
    "/terrain/preview.webp",
    "/terrain/sky.webp",
  ]);
  const initiators = await page.evaluate(() =>
    performance
      .getEntriesByType("resource")
      .filter((entry) => /\/terrain\/(preview|atlas)\.webp$/.test(entry.name))
      .map((entry) => (entry as PerformanceResourceTiming).initiatorType),
  );
  assert.deepEqual(initiators, ["link", "fetch"]);
  for (const level of [12, 24]) {
    const loaded = page.waitForResponse(
      (r) =>
        r.url().includes(`/terrain/${level}/`) &&
        r.headers()["content-type"].includes("image/webp"),
    );
    await button("Zoom in").click();
    await button("Zoom in").click();
    await loaded;
  }
  await button("Reset view").click();
  // The highlight on either link runs up to the divider between them.
  const gameLinks = page.locator(".game-link");
  const divider = () =>
    gameLinks.evaluate((el) => getComputedStyle(el, "::before").opacity);
  assert.equal(await divider(), "1");
  for (const name of ["Flags", "Capitals"]) {
    const link = gameLinks.getByRole("link", { name, exact: true });
    await link.hover();
    assert.equal(await divider(), "0", name);
    await page.mouse.move(640, 700);
    assert.equal(await divider(), "1");
  }
  await gameLinks.getByRole("link", { name: "Flags", exact: true }).focus();
  for (const key of ["Tab", "Shift+Tab"]) {
    await page.keyboard.press(key);
    assert.equal(await divider(), "0", key);
  }
  await guess.focus();
  assert.equal(await divider(), "1");
  await page.keyboard.type("Texas");
  assert.match(await status.innerText(), /Texas/);
  const toast = status.locator(".answer-toast");
  const score = page.locator(".score strong");
  await guess.pressSequentially("Washington");
  assert.equal(await guess.inputValue(), "");
  assert.equal(await score.textContent(), "2");
  assert.equal(await toast.innerText(), "Washington");
  await guess.pressSequentially(" D.C.");
  assert.equal(await guess.inputValue(), "");
  assert.equal(await toast.innerText(), "District of Columbia · Bonus");
  assert.equal(await score.textContent(), "2");
  await guess.fill("Ohio");
  await guess.press("Enter");
  assert.match(await status.innerText(), /Ohio/);
  await guess.fill("Ohio");
  assert.match(await status.innerText(), /already/);
  await button("Pause").click();
  assert.ok(await button("Find a missing place to the east").isHidden());
  assert.ok(await guess.isDisabled());
  await button("Resume").click();
  await button("Choose game").click();
  await game("World").click();
  await button("Cancel").click();
  assert.match((await page.locator(".score").textContent()) ?? "", /3\/50/);
  await button("Round options").click();
  await button("Reset").click();
  await button("Reset round").click();
  await button("Choose game").click();
  await button("Practice").click();
  await game("US States").click();
  await button("Locate a missing place").waitFor();
  await page.mouse.move(640, 372, { steps: 4 });
  await page.waitForTimeout(250);
  await page.mouse.click(640, 372, { button: "right" });
  await page.getByRole("dialog", { name: "Reveal this place?" }).waitFor();
  await page.keyboard.press("Escape");
  await button("Locate a missing place").click();
  await button("First letter").click();
  const letter = (await status.innerText()).match(/Starts with (\p{L})/u)![1];
  assert.equal(await guess.inputValue(), letter);
  assert.ok(await guess.evaluate((el) => document.activeElement === el));
  await page.keyboard.type("xyz");
  assert.equal(await guess.inputValue(), letter + "xyz");
  await guess.fill("");
  assert.equal(await guess.inputValue(), "");
  await button("Reveal place").click();
  await button("Reveal").click();
  await button("List").click();
  assert.match(await page.locator(".drawer").innerText(), /1 revealed/);
  // One of fifty places is resolved, and only by a reveal.
  assert.equal(
    await button("List").getAttribute("aria-description"),
    "0 of 50 found, 1 revealed",
  );
  const arc = (kind: string) =>
    page
      .locator(`.meter [data-kind="${kind}"]`)
      .evaluate((el) => 1 - Number(el.getAttribute("stroke-dashoffset")));
  assert.ok(Math.abs((await arc("revealed")) - 1 / 50) < 1e-9);
  assert.equal(await arc("found"), 0);
  await button("Finish & show answers").click();
  await button("Finish").click();
  assert.ok(await guess.isDisabled());
  const practiceRuns = await savedRuns(page);
  // Resetting the timed round must not record an extra result.
  assert.equal(practiceRuns.length, 1);
  assert.equal(practiceRuns[0].kind, "practice");
  assert.equal(practiceRuns[0].revealed, 1);
  assert.equal(practiceRuns[0].found, 0);
  await button("Practice missed places").click();
  await page.waitForSelector("#guess:enabled");
  // Hold the atlas request so even a fast machine exercises the pending UI.
  const { promise: atlasGate, resolve: releaseAtlas } =
    Promise.withResolvers<void>();
  const atlasUrl = "**/countries-50m*.js";
  const requestedAtlas = page.waitForRequest(atlasUrl);
  await page.route(
    atlasUrl,
    async (route) => {
      await atlasGate;
      await route.continue();
    },
    { times: 1 },
  );
  await button("Choose game").click();
  await game("Africa").click();
  try {
    await requestedAtlas;
    await button("Loading map").waitFor();
    assert.ok(await guess.isDisabled());
    for (const name of [
      "Loading map",
      "Choose game",
      "Round options",
      "List",
      "Zoom in",
    ])
      assert.ok(await button(name).isDisabled(), name);
    assert.equal(
      await page
        .locator(".map-loader")
        .evaluate((el) => getComputedStyle(el).animationName),
      "none",
    );
    await page.keyboard.type("Ohio");
    assert.equal(await guess.inputValue(), "");
  } finally {
    releaseAtlas();
  }
  await page.waitForSelector("#guess:enabled");
  assert.ok(await button("Submit").isEnabled());
  assert.ok(await guess.evaluate((el) => document.activeElement === el));
  await guess.pressSequentially("Comoros");
  assert.match(await status.innerText(), /Comoros/);
  await guess.pressSequentially("Niger");
  assert.equal(await guess.inputValue(), "");
  assert.equal(await score.textContent(), "2");
  assert.equal(await toast.innerText(), "Niger");
  await toast.waitFor({ state: "hidden" });
  await guess.pressSequentially("ia");
  assert.equal(await toast.innerText(), "Nigeria");
  assert.equal(await score.textContent(), "3");
  await guess.pressSequentially("Guinea-Bissau");
  assert.equal(await toast.innerText(), "Guinea-Bissau");
  assert.equal(await score.textContent(), "5");
  assert.equal(await guess.inputValue(), "");
  await guess.fill("France");
  await guess.press("Enter");
  assert.match(await status.innerText(), /outside/);
  await select("Europe");
  await guess.pressSequentially("UK");
  assert.equal(await guess.inputValue(), "");
  assert.equal(await toast.innerText(), "United Kingdom");
  assert.equal(await score.textContent(), "1");
  await guess.pressSequentially("Uk");
  assert.equal(await guess.inputValue(), "Uk");
  assert.equal(await score.textContent(), "1");
  await guess.pressSequentially("raine");
  assert.equal(await guess.inputValue(), "");
  assert.equal(await toast.innerText(), "Ukraine");
  assert.equal(await score.textContent(), "2");
  await select("World");
  await guess.pressSequentially("US");
  assert.equal(await toast.innerText(), "United States");
  assert.equal(await guess.inputValue(), "");
  await guess.pressSequentially("Australia");
  assert.equal(await toast.innerText(), "Australia");
  assert.equal(await guess.inputValue(), "");
  await guess.pressSequentially("russia");
  assert.equal(await guess.inputValue(), "");
  assert.equal(await toast.innerText(), "Russia");
  await guess.pressSequentially("n Federation");
  assert.equal(await guess.inputValue(), "");
  assert.equal(await toast.innerText(), "Russia");
  await guess.pressSequentially("vatican");
  assert.equal(await guess.inputValue(), "");
  assert.equal(await toast.innerText(), "Vatican City");
  await guess.pressSequentially(" City State");
  assert.equal(await toast.innerText(), "Vatican City");
  assert.equal(await guess.inputValue(), "");
  assert.equal(await score.textContent(), "4");
  // The hint bar must leave both controls reachable, even in short views.
  for (const height of [490, 600, 844]) {
    await page.setViewportSize({ width: 340, height });
    await button("Reset view").click({ trial: true });
    await button("List").click({ trial: true });
  }
  await page.setViewportSize({ width: 320, height: 568 });
  const footer = page.getByRole("contentinfo");
  const privacy = footer.getByRole("button", { name: "Privacy" });
  await privacy.click();
  const dialog = page.getByRole("dialog", { name: "Privacy" });
  assert.match(await dialog.innerText(), /Analytics is off/);
  await page.keyboard.press("t");
  assert.ok(await dialog.evaluate((el) => el.contains(document.activeElement)));
  assert.equal(await guess.inputValue(), "");
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.ok(await privacy.evaluate((el) => document.activeElement === el));
  assert.match(await footer.innerText(), /© \d{4} Which Place/);
  assert.doesNotMatch(await footer.innerText(), /Pieter Ouwerkerk/);
  const github = footer.getByRole("link", { name: "GitHub" });
  assert.equal(
    await github.getAttribute("href"),
    "https://github.com/pouwerkerk/which.place",
  );
  assert.equal(await github.getAttribute("target"), "_blank");
  await github.click({ trial: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  assert.match(await footer.innerText(), /Made by Pieter Ouwerkerk/);
  assert.doesNotMatch(await footer.innerText(), /©/);
  await page.setViewportSize({ width: 390, height: 844 });
  await button("List").click();
  await page.locator(".region-toggle").first().click();
  assert.ok(await button("List").isVisible());
  // Both overview levels must show the Great Lakes before detail tiles load.
  for (const level of ["preview", "atlas"]) {
    const water = await page.evaluate(async (level) => {
      const image = new Image();
      image.src = "/terrain/" + level + ".webp";
      await image.decode();
      const ctx = new OffscreenCanvas(image.width, image.height).getContext(
        "2d",
      )!;
      ctx.drawImage(image, 0, 0);
      return [
        [-87.5, 47.7],
        [-87, 44],
        [-82.5, 44.8],
        [-81.5, 42.25],
        [-77.8, 43.65],
        [-85, 44], // Lower Michigan, between the lakes
      ].map(([lng, lat]) => {
        const x = Math.floor(((lng + 180) * image.width) / 360);
        const y = Math.floor(((90 - lat) * image.height) / 180);
        const [red, , blue] = ctx.getImageData(x, y, 1, 1).data;
        return blue > red;
      });
    }, level);
    assert.deepEqual(water, [true, true, true, true, true, false], level);
  }
  // Natural Earth's antialiased river banks used to be painted as snow.
  // Sample an inland crop in and around Virginia, excluding the bright coast.
  const { river, flecks } = await page.evaluate(async () => {
    const image = new Image();
    image.src = "/terrain/24/6-3.webp";
    await image.decode();
    const canvas = new OffscreenCanvas(image.width, image.height);
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    const { data, width } = ctx.getImageData(0, 0, image.width, image.height);
    const blue = (i: number) => data[i] < 95 && data[i + 2] - data[i] > 45;
    let river = 0,
      flecks = 0;
    for (let y = 258; y < 503; y++) {
      for (let x = 260; x < 700; x++) {
        const i = (y * width + x) * 4;
        if (blue(i)) river++;
        if (
          data[i] > 191 &&
          data[i + 1] > 201 &&
          data[i + 2] > 178 &&
          [-width, 0, width].some((row) =>
            [-1, 0, 1].some((col) => blue(i + 4 * (row + col))),
          )
        )
          flecks++;
      }
    }
    return { river, flecks };
  });
  assert.ok(river > 2000 && flecks < 30, JSON.stringify({ river, flecks }));
  // Switch a live round in both directions, then check a cold flat-map start.
  const changeView = async (name: string, animate = false) => {
    await button("Round options").click();
    assert.equal(await button(name).getAttribute("aria-pressed"), "false");
    await button(name).click();
    if (animate) {
      // Both renderers overlap only during the mesh transition.
      await page.waitForFunction(() => {
        const stage = document.querySelector<HTMLElement>(
          ".map-stage[data-from]",
        );
        return (
          stage?.querySelector(".globe-wrapper canvas") &&
          stage.querySelector(".terrain") &&
          stage.style.getPropertyValue("--sheet") === "1" &&
          stage.style.getPropertyValue("--outlines") === "0"
        );
      });
    }
    await page.locator('.app[data-loading="false"]').waitFor();
    assert.equal(await page.locator(".globe-wrapper, .flat-map").count(), 1);
  };
  await changeView("Flat map");
  await page.locator(".flat-map canvas").first().waitFor();
  assert.match((await page.locator(".score").textContent()) ?? "", /4\/194/);
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector("#guess:enabled");
  await page.locator(".flat-map canvas").first().waitFor();
  const resources = await page.evaluate(() =>
    performance.getEntriesByType("resource").map((r) => r.name),
  );
  assert.ok(resources.some((url) => url.endsWith("/terrain/atlas.webp")));
  assert.ok(!resources.some((url) => /\/earth[.-].*\.js/.test(url)));
  // The address brought back the same game and settings.
  assert.equal(
    await button("Choose game").getAttribute("aria-description"),
    "World, Practice",
  );
  await button("Choose game").click();
  await button("Timed").click();
  await game("Oceania").click();
  await page.waitForSelector("#guess:enabled");
  await page.locator(".mode-switch:not(:disabled)").waitFor();
  await guess.fill("Fiji");
  assert.match(await status.innerText(), /Fiji/);
  await button("List").click();
  await page.locator(".region-toggle").filter({ hasText: "Fiji" }).click();
  await button("Reset view").click();
  await page.setViewportSize({ width: 1280, height: 800 });
  await select("US States");
  await guess.fill("Texas");
  await page.mouse.click(640, 380, { button: "right" });
  await page.getByRole("dialog", { name: "Reveal this place?" }).waitFor();
  await page.keyboard.press("Escape");
  await page.mouse.click(640, 380);
  await guess.fill("partial");
  await button("First letter").click();
  assert.match(await status.innerText(), /Starts with/);
  assert.equal(await guess.inputValue(), "partial");
  await guess.fill("");
  await button("Reset view").click();
  await button("Zoom in").click();
  await button("Zoom out").click();
  // Expand a close view with a continuous trackpad gesture. A cached
  // vector extent previously left just a strip in the middle of the screen.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const coverage = await page.evaluate(async () => {
    const viewport = document.querySelector(".ol-viewport")!;
    const canvas = viewport.querySelector("canvas")!;
    const ctx = canvas.getContext("2d")!;
    const samples = [];
    for (let i = 0; i < 12; i++) {
      viewport.dispatchEvent(
        new WheelEvent("wheel", {
          ctrlKey: true,
          deltaY: i === 0 ? 1 : i < 5 ? -32 : 20,
          clientX: 640,
          clientY: 380,
          bubbles: true,
          cancelable: true,
        }),
      );
      await new Promise(requestAnimationFrame);
      // A north-south transect through the Great Plains stays on land.
      const line = ctx.getImageData(640, 230, 1, 250).data;
      samples.push(line.filter((v, i) => i % 4 === 3 && v > 0).length);
    }
    return samples;
  });
  assert.ok(
    coverage.every((n) => n > 200),
    JSON.stringify(coverage),
  );
  await button("Reset view").click();
  await guess.fill("Calif");
  await changeView("Globe", true);
  await page.locator(".globe-wrapper canvas").waitFor();
  assert.equal(await guess.inputValue(), "Calif");
  assert.match((await page.locator(".score").textContent()) ?? "", /1\/50/);
  assert.ok(await button("Pause").isVisible());
  await changeView("Flat map", true);
  assert.equal(await guess.inputValue(), "Calif");
  await guess.fill("Ohio");
  assert.match((await page.locator(".score").textContent()) ?? "", /2\/50/);
  assert.deepEqual(errors, []);
  await page.close();

  // A failed overview should leave the preview usable. Only show the
  // borders-only message if neither image arrived.
  const degraded = await browser.newPage({
    reducedMotion: "reduce",
    timezoneId: zone,
  });
  await degraded.route("**/terrain/sky.webp", (route) => route.abort());
  await degraded.route("**/terrain/atlas.webp", (route) => route.abort());
  await degraded.goto(url, { waitUntil: "networkidle" });
  await degraded.waitForSelector("#guess:enabled");
  assert.equal(await degraded.locator(".map-error").count(), 0);
  await degraded.route("**/terrain/preview.webp", (route) => route.abort());
  await degraded.reload();
  await degraded.getByText(/Terrain unavailable/).waitFor();
  // On the plain blue globe, only state outlines should be bright in this
  // central US crop. Hide the error text for the screenshot.
  await degraded.waitForSelector("#guess:enabled");
  const countBorders = async () => {
    const crop = await degraded.screenshot({
      clip: { x: 560, y: 290, width: 160, height: 100 },
      style: ".map-error { visibility: hidden }",
    });
    return degraded.evaluate(async (png) => {
      const image = new Image();
      image.src = "data:image/png;base64," + png;
      await image.decode();
      const { width, height } = image;
      const ctx = new OffscreenCanvas(width, height).getContext("2d")!;
      ctx.drawImage(image, 0, 0);
      const { data } = ctx.getImageData(0, 0, width, height);
      let bright = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > 180 && data[i + 1] > 180 && data[i + 2] > 160) bright++;
      }
      return bright;
    }, crop.toString("base64"));
  };
  assert.ok((await countBorders()) > 100, "No state outlines at home");
  // Drag into the Atlantic. The map should stay there until release.
  await degraded.mouse.move(640, 360);
  await degraded.mouse.down();
  await degraded.mouse.move(360, 360, { steps: 12 });
  await degraded.waitForTimeout(650);
  assert.ok((await countBorders()) < 10, "Pulled back before release");
  await degraded.mouse.up();
  await degraded.waitForTimeout(450);
  assert.ok((await countBorders()) > 30, "Did not return to the US coast");
  await degraded.fill("#guess", "Alabama");
  assert.match((await degraded.locator(".score").textContent()) ?? "", /1\/50/);
  await degraded.close();

  const fallback = await browser.newPage({ timezoneId: zone });
  await fallback.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = new Proxy(original, {
      apply(target, canvas, args) {
        return args[0].startsWith("webgl")
          ? null
          : Reflect.apply(target, canvas, args);
      },
    });
  });
  await fallback.goto(url);
  await fallback.getByText(/3D map unavailable/).waitFor();
  await fallback.fill("#guess", "Alabama");
  assert.match((await fallback.locator(".score").textContent()) ?? "", /1\/50/);
  await fallback.route(atlasUrl, (route) => route.abort());
  const fallbackButton = (name: string) =>
    fallback.getByRole("button", { name, exact: true });
  await fallbackButton("Choose game").click();
  await fallback
    .getByRole("dialog")
    .getByRole("link", { name: "World", exact: true })
    .click();
  await fallbackButton("Change game").click();
  await fallback.getByRole("alert").waitFor();
  assert.equal(await fallback.locator(".map-loader").count(), 0);
  await fallbackButton("Dismiss").click();
  await fallbackButton("Resume").click();
  await fallback.fill("#guess", "Alaska");
  assert.match((await fallback.locator(".score").textContent()) ?? "", /2\/50/);
  await fallback.unroute(atlasUrl);
  await fallback.reload();
  await fallbackButton("Use flat map").click();
  await fallback.locator(".flat-map canvas").first().waitFor();
  await fallback.fill("#guess", "Arizona");
  assert.match((await fallback.locator(".score").textContent()) ?? "", /1\/50/);
  await checkAnswerList(browser, url);
  await checkBonuses(browser, url);
  await checkMapKeyboard(browser, url);
  await checkMapSelection(browser);
  await checkLeaving(browser, url);
  await checkRoutes(browser, url);
  await checkFlags(browser, url);
  await checkCapitals(browser, url);
  await checkHistory(browser, url);
  for (const view of ["globe", "flat"]) await checkGestures(browser, url, view);
  console.log(
    "Checked the mobile map keyboard, routes, flags, capitals, run history, touch and scroll gestures, flat map switching, local terrain, loading and recovery, round controls, hints, guesses, mobile list and WebGL fallback.",
  );
} finally {
  await browser?.close();
  await server.close();
}
