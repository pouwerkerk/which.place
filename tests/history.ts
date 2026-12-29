import { savedRuns, historyKey as key } from "./saved-runs.ts";
import type { Browser } from "playwright";
import { checkFade, waitForFade } from "./scroll-fade.ts";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { zone } from "./expected-pages.ts";

export async function checkHistory(browser: Browser, url: string) {
  const page = await browser.newPage({
    timezoneId: zone,
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(10000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const saved = () => savedRuns(page);
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const guess = page.locator("#guess");
  const finish = async () => {
    await click("Round options");
    await click("Finish & show answers");
    await click("Finish");
    await page.locator(".drawer[open]").waitFor();
  };
  const history = async () => {
    await click("Round options");
    await click("Run history");
    await page.locator(".history[open]").waitFor();
  };
  await page.addInitScript(() =>
    localStorage.setItem("which.place.mapView", "flat"),
  );
  await page.goto(url);
  await history();
  assert.match(await page.locator(".history").innerText(), /No finished runs/);
  await click("Close history");
  await guess.fill("Texas");
  await guess.fill("Washington DC");
  await click("Pause");
  await click("Give up");
  await click("Cancel");
  assert.ok(await guess.isDisabled());
  assert.equal(
    await page.evaluate((key) => localStorage.getItem(key), key),
    null,
  );
  await click("Give up");
  await click("Finish");
  await page.locator(".drawer[open]").waitFor();
  await checkFade(page, ".places");
  await click("Collected");
  await waitForFade(page, ".places", false);
  const [first] = await saved();
  assert.ok(
    first.id &&
      first.finishedAt &&
      first.elapsedMs !== null &&
      first.elapsedMs > 0,
  );
  assert.equal(first.kind, "timed");
  assert.equal(first.found, 1);
  assert.equal(first.bonus, 1);
  await page.reload();
  await history();
  assert.equal(await page.locator(".runs summary").count(), 1);
  assert.deepEqual(await saved(), [first]);
  await page.keyboard.press("Escape");
  await guess.fill("Ohio");
  await guess.fill("Texas");
  await finish();
  const comparison = page.locator(".run-comparison");
  assert.match(await comparison.innerText(), /1 more than last run/);
  const [second, original] = await saved();
  assert.notEqual(second.id, first.id);
  assert.deepEqual(original, first);
  await comparison.click();
  assert.equal(await page.getByLabel("Filter by mode").inputValue(), "timed");
  assert.equal(await page.locator(".runs details[open]").count(), 1);
  await page.getByLabel("Filter by mode").selectOption("practice");
  assert.equal(await page.locator(".runs summary").count(), 0);
  await click("Close history");
  await click("Practice missed places");
  await guess.fill("Arizona");
  await finish();
  assert.match(await comparison.innerText(), /First try with this set/);
  const [retry] = await saved();
  assert.equal(retry.kind, "retry");
  assert.equal(retry.total, 48);
  assert.equal(retry.elapsedMs, null);

  // Complete a timed game without pressing Enter, ending on a shared prefix.
  await page.reload();
  type State = { id: string; properties: { name: string } };
  const atlas: { objects: { states: { geometries: State[] } } } = JSON.parse(
    await readFile("node_modules/us-atlas/states-10m.json", "utf8"),
  );
  for (const { id, properties } of atlas.objects.states.geometries) {
    if (["11", "53", "60", "66", "69", "72", "78"].includes(String(id)))
      continue;
    await guess.fill(properties.name);
  }
  await guess.fill("Washington");
  await comparison.waitFor();
  assert.equal(
    await page.locator(".drawer .answer-toast").innerText(),
    "Washington",
  );
  const all = await saved();
  assert.equal(all.length, 4);
  assert.equal(all[0].found, 50);
  await checkFade(page, ".places");
  assert.match(await comparison.innerText(), /48 more than last run/);
  await click("Close list");
  await click("Play again");
  await guess.fill("Utah");
  await history();
  await click("Clear history");
  await click("Cancel");
  assert.deepEqual(await saved(), all);
  await click("Clear history");
  await click("Clear all");
  assert.equal(
    await page.evaluate((key) => localStorage.getItem(key), key),
    null,
  );
  assert.equal(
    await page.evaluate(() => localStorage.getItem("which.place.mapView")),
    "flat",
  );
  assert.match((await page.locator(".score").textContent()) ?? "", /1\/50/);

  // Mix damaged and duplicate records into a full history.
  await page.evaluate(
    ({ key, run }) => {
      const runs = Array.from({ length: 200 }, (_, i) => ({
        ...run,
        id: String(i),
        elapsedMs: 60000 + i * 1000,
      }));
      localStorage.setItem(
        key,
        JSON.stringify([null, runs[0], { ...run, found: 51 }, ...runs]),
      );
    },
    { key, run: all[0] },
  );
  await page.reload();
  await history();
  assert.equal(await page.locator(".runs summary").count(), 200);
  await checkFade(page, ".runs");
  await page.locator(".runs summary").first().click();
  assert.match(
    await page.locator(".runs .run-info").first().innerText(),
    /00:01 faster/,
  );
  await click("Close history");
  await guess.fill("Maine");
  await finish();
  const capped = await saved();
  assert.equal(capped.length, 200);
  assert.equal(capped.at(-1)?.id, "198");
  assert.equal(new Set(capped.map((r) => r.id)).size, 200);

  await page.evaluate((key) => localStorage.setItem(key, "{"), key);
  await page.reload();
  await page.evaluate(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("Blocked");
      },
    });
  });
  await guess.fill("Maine");
  await finish();
  assert.match(await comparison.innerText(), /This tab only/);
  await comparison.click();
  assert.equal(await page.locator(".runs summary").count(), 1);
  assert.deepEqual(errors, []);
  await page.close();
}
