import assert from "node:assert/strict";
import type { Browser } from "playwright";
import { savedRuns } from "./saved-runs.ts";

export async function checkTerritoryBonuses(browser: Browser, url: string) {
  const page = await browser.newPage({
    reducedMotion: "reduce",
    viewport: { width: 390, height: 844 },
  });
  page.setDefaultTimeout(5000);
  await page.addInitScript(() =>
    localStorage.setItem("which.place.flags.autoAdvance.wrong", "0"),
  );
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  try {
    for (const [game, slug, total, bonus] of [
      ["flags", "us-states", 50, 6],
      ["capitals", "us-states", 50, 5],
      ["flags", "canada", 10, 3],
    ] as const) {
      await page.goto(url + game + "/" + slug + "/");
      const choices = page.locator(".flag-grid button");
      await choices.first().waitFor();
      for (let i = 0; i < total; i++) await page.keyboard.press("1");
      const start = button("Play " + bonus + " bonus questions");
      await start.waitFor();
      const runs = await savedRuns(page);
      assert.equal(runs[0].total, total);
      assert.equal(runs[0].kind, "timed");
      await start.click();
      await button("End bonus").click();
      await start.click();
      const prompts = new Set<string>();
      for (let i = 0; i < bonus; i++) {
        assert.equal(await choices.count(), bonus);
        prompts.add(await page.locator(".flag-prompt h2").innerText());
        await page.keyboard.press("1");
      }
      await page.getByText(/^Bonus · \d+ of \d+ correct$/).waitFor();
      assert.equal(prompts.size, bonus);
      if (game === "flags" && slug === "us-states")
        assert.ok(prompts.has("District of Columbia"));
      assert.deepEqual(await savedRuns(page), runs);
      assert.equal(
        await page.locator(".flag-review li").count(),
        total + bonus,
      );
    }
  } finally {
    await page.close();
  }
}
