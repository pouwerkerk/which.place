import type { Browser } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { boundsOf } from "./bounds.ts";
import { historyKey, savedRuns } from "./saved-runs.ts";

type State = { id: string; properties: { name: string } };

// Finish a round that mixes found, revealed and bonus places, then check that
// every summary separates the bonuses and explains them.
export async function checkBonuses(browser: Browser, url: string) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(8000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const guess = page.locator("#guess:enabled");
  const rows = page.locator(".answer-rows");
  const recap = page.locator(".recap strong");
  const drawer = page.locator(".drawer");
  const why = (name: string) => button(`Why ${name} is a bonus`);
  const tip = page.locator(".bonus-reason:popover-open");
  const atlas: { objects: { states: { geometries: State[] } } } = JSON.parse(
    await readFile("node_modules/us-atlas/states-10m.json", "utf8"),
  );
  const names = atlas.objects.states.geometries
    .filter(({ id }) => Number(id) < 60 && id !== "11")
    .map(({ properties }) => properties.name);
  try {
    await page.goto(url + "maps/us-states/?view=list");
    await guess.waitFor();
    // Washington ends the round, so find everything else first.
    for (const name of names) if (name !== "Washington") await guess.fill(name);
    await guess.fill("Guam");
    await why("Guam").click();
    assert.match(await tip.innerText(), /US territory, not a state/);
    await page.keyboard.press("Escape");
    await tip.waitFor({ state: "hidden" });
    await why("Guam").focus();
    await page.keyboard.press("Enter");
    await tip.waitFor();
    const { x, y, width, height } = await boundsOf(tip);
    assert.ok(x >= 0 && y >= 0 && x + width <= 390 && y + height <= 844);
    await page.keyboard.press("Escape");
    // Opening the reason leaves the row unselected.
    assert.equal(await rows.locator("[data-selected]").count(), 0);
    await guess.fill("Washington");
    await recap.waitFor();
    assert.match(
      await recap.innerText(),
      /^All places found! · \d\d:\d\d\nBonus: 1 found$/,
    );
    const [run] = await savedRuns(page);
    assert.equal(run.bonusRevealed, 0);

    await why("Guam").and(drawer.locator("button")).click();
    assert.match(await tip.innerText(), /US territory/);
    await page.keyboard.press("Escape");
    await tip.waitFor({ state: "hidden" });
    // Escape closes the reason first and leaves the drawer open.
    assert.ok(await drawer.isVisible());

    // A run saved before the split keeps its original wording.
    const old = { ...run, id: "old", bonus: 1, revealed: 6 };
    delete old.bonusRevealed;
    const recent = { ...old, id: "new", bonusRevealed: 1 };
    await page.evaluate(
      ({ key, runs }) => localStorage.setItem(key, JSON.stringify(runs)),
      { key: historyKey, runs: [recent, old] },
    );
    await page.reload();
    await guess.waitFor();
    await button("Round options").click();
    await button("Run history").click();
    const info = page.locator(".run-info > small:first-of-type");
    assert.deepEqual(
      (await info.allTextContents()).map((text) => text.trim()),
      ["5 revealed · Bonus: 1 found · 1 revealed", "1 bonus · 6 revealed"],
    );
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
