import type { Page } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export async function checkCredits(page: Page) {
  await page.getByRole("button", { name: "About", exact: true }).click();
  const about = page.locator("dialog.about");
  const creator = about.getByRole("link", { name: "Pieter Ouwerkerk" });
  assert.equal(await creator.getAttribute("href"), "https://pieter.is");
  assert.equal(await creator.getAttribute("target"), "_blank");
  const credits = about.locator("details");
  const summary = credits.locator("summary", { hasText: "Credits" });
  const license = credits.getByRole("link", {
    name: "Open Database License 1.0",
  });
  await summary.waitFor();
  assert.equal(await credits.evaluate((el) => el.hasAttribute("open")), false);
  await summary.click();
  await license.waitFor();

  async function save(name: string, filename: string) {
    const pending = page.waitForEvent("download");
    await credits.getByText(name, { exact: true }).click();
    const download = await pending;
    assert.equal(download.suggestedFilename(), filename);
    return readFile(await download.path(), "utf8");
  }

  const countries: { cca2: string; ccn3: string }[] = JSON.parse(
    await save("Country data (JSON)", "countries.json"),
  );
  assert.equal(countries.length, 249);
  assert.equal(countries.find((c) => c.cca2 === "XK")?.ccn3, "XK");
  assert.equal(
    countries.some((c) => c.cca2 === "AQ"),
    false,
  );
  assert.equal(
    await save("MIT license", "LICENSE.txt"),
    await readFile("LICENSE", "utf8"),
  );
  const notices = await save("Third-party notices", "third-party-notices.txt");
  assert.ok(
    notices.includes((await readFile("THIRD_PARTY.md", "utf8")).trim()),
  );
  await summary.press("Space");
  await license.waitFor({ state: "hidden" });
  assert.equal(await credits.evaluate((el) => el.hasAttribute("open")), false);
  await page.keyboard.press("Escape");
  await credits.waitFor({ state: "hidden" });
}
