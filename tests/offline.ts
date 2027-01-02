// Open the single-file edition from disk. Run `npm run offline` first.
import assert from "node:assert/strict";
import { checkCredits } from "./credits.ts";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { zone } from "./expected-pages.ts";

const file = pathToFileURL(resolve("dist/Which Place.html")).href;
const browser = await chromium.launch({
  channel: process.env.BROWSER || "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    reducedMotion: "reduce",
    timezoneId: zone,
  });
  page.setDefaultTimeout(15000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // Everything is in the file. Nothing may be fetched, least of all analytics.
  const requests: string[] = [];
  page.on("request", (r) => {
    if (!/^(data|blob):/.test(r.url()) && r.url() !== file)
      requests.push(r.url());
  });
  // The home page's welcome repeats a few link names.
  const link = (name: string) =>
    page
      .getByRole("link", { name, exact: true })
      .and(page.locator("a:not(.welcome a)"));
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const guess = page.locator("#guess:enabled");
  const flags = page.locator(".flag-grid button:enabled");
  const shown = (name: string) =>
    page
      .locator(".mode-switch strong")
      .getByText(name, { exact: true })
      .waitFor();
  const fragment = () => new URL(page.url()).hash;

  await page.goto(file);
  assert.equal(
    await page.locator('link[rel="icon"]').getAttribute("href"),
    "data:image/svg+xml;base64," +
      (await readFile("public/favicon.svg", "base64")),
  );
  await guess.waitFor();
  await checkCredits(page);
  await guess.fill("Texas");
  assert.match((await page.locator(".score").textContent()) ?? "", /1\/50/);
  await button("Round options").click();
  await button("Reset").click();
  await button("Reset round").click();

  // Routes live in the fragment, because a file cannot change its path.
  await button("Choose game").click();
  assert.equal(await link("Europe").getAttribute("href"), "#maps/europe");
  await link("Europe").click();
  await shown("Europe");
  await guess.waitFor();
  assert.equal(fragment(), "#maps/europe");
  await link("Flags").click();
  await shown("Flags of Europe");
  assert.equal(fragment(), "#flags/europe");
  assert.equal(await flags.count(), 6);
  await page.goBack();
  await shown("Europe");
  await page.goForward();
  await shown("Flags of Europe");
  await page.reload();
  await shown("Flags of Europe");
  await link("Capitals").click();
  await shown("Capitals of Europe");
  assert.equal(fragment(), "#capitals/europe");
  assert.equal(await page.locator(".flag-grid button span").count(), 6);
  await page.reload();
  await shown("Capitals of Europe");
  await link("Maps").click();
  await shown("Europe");
  assert.equal(fragment(), "#maps/europe");

  // Practice follows the region across games and survives a file reload.
  await guess.waitFor();
  await button("Choose game").click();
  await button("Practice").click();
  await link("Canada").click();
  await shown("Canada");
  await guess.waitFor();
  await link("Flags").click();
  await shown("Flags of Canada");
  assert.equal(fragment(), "#flags/canada?mode=practice");
  await page.reload();
  await shown("Flags of Canada");
  assert.equal(await page.locator(".mode-switch span").innerText(), "Practice");

  // The link to the flags that older copies used.
  await page.goto(file + "#flags");
  await shown("World flags");
  await button("Choose flag set").click();
  await page
    .locator(".picker .maps a")
    .filter({ hasText: "United States" })
    .click();
  await button("Hard").click();
  assert.equal(await button("Hard").getAttribute("aria-pressed"), "true");
  await page
    .locator(".flag-grid img")
    .evaluateAll((images) =>
      Promise.all(images.map((img) => (img as HTMLImageElement).decode())),
    );
  await button("Round options").click();
  assert.equal(
    await page.getByRole("checkbox", { name: "Usage analytics" }).count(),
    0,
  );
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
  console.log(
    "Checked the offline file: maps, flags, capitals, fragment routes, history and no network requests.",
  );
} finally {
  await browser.close();
}
