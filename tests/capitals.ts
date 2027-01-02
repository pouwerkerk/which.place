import assert from "node:assert/strict";
import type { Browser } from "playwright";
import { savedRuns } from "./saved-runs.ts";

const canada: Record<string, string> = {
  Alberta: "Edmonton",
  "British Columbia": "Victoria",
  Manitoba: "Winnipeg",
  "New Brunswick": "Fredericton",
  "Newfoundland and Labrador": "St. John’s",
  "Nova Scotia": "Halifax",
  "Northwest Territories": "Yellowknife",
  Nunavut: "Iqaluit",
  Ontario: "Toronto",
  "Prince Edward Island": "Charlottetown",
  Quebec: "Québec City",
  Saskatchewan: "Regina",
  Yukon: "Whitehorse",
};

export async function checkCapitals(browser: Browser, url: string) {
  const page = await browser.newPage({
    reducedMotion: "reduce",
    viewport: { width: 375, height: 750 },
  });
  page.setDefaultTimeout(8000);
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const link = (name: string) =>
    page.getByRole("link", { name, exact: true }).click();
  const prompt = page.locator(".flag-prompt h2");
  const grid = page.locator(".flag-grid button span");
  const progress = page.getByRole("progressbar", {
    name: "Capitals attempted",
  });
  const input = page.getByRole("textbox", { name: "Name the capital" });
  const finish = async () => {
    await click("Round options");
    await click("Finish & show answers");
    await click("Finish");
    await page.locator(".flag-review").waitFor();
  };

  await page.goto(url + "flags/world/?difficulty=hard");
  await link("Capitals");
  await page.waitForURL(url + "capitals/world/");
  assert.equal(await progress.getAttribute("aria-valuemax"), "194");
  assert.equal(await page.getByRole("button", { name: "Hard" }).count(), 0);
  await prompt.locator(".flag-art .flag-weave").waitFor();
  await grid.first().waitFor();
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 750 });
    const offsets = await grid.evaluateAll((labels) =>
      labels.map((label) => {
        const text = label.getBoundingClientRect();
        const card = label.parentElement!.getBoundingClientRect();
        return (text.top + text.bottom - card.top - card.bottom) / 2;
      }),
    );
    assert.ok(
      offsets.every((offset) => Math.abs(offset) < 0.5),
      width + "px",
    );
  }
  await click("Choose capital set");
  await click("Practice");
  await page.locator(".picker a").filter({ hasText: "Canada" }).click();
  await page.waitForURL(url + "capitals/canada/?mode=practice");
  const first = await prompt.innerText();
  const cities = await grid.allTextContents();
  assert.equal(new Set(cities).size, 6);
  const index = cities.indexOf(canada[first]);
  assert.ok(index >= 0, first);
  await page.keyboard.press(String(index + 1));
  await page.getByLabel("1 correct").waitFor();
  await link("Flags");
  await click("Cancel");
  assert.equal(await progress.getAttribute("aria-valuenow"), "1");
  const second = await prompt.innerText();
  assert.notEqual(first, second);
  const wrong = (await grid.allTextContents()).find(
    (c) => c !== canada[second],
  )!;
  await click(wrong);
  assert.equal(
    await page.locator(".flag-grid .right span").innerText(),
    canada[second],
  );
  await finish();
  const review = page.locator(".flag-review li");
  assert.equal(await review.count(), 10);
  assert.ok((await review.nth(1).innerText()).includes(canada[second]));
  assert.equal((await savedRuns(page))[0].modeId, "capitals-CA-match");
  await click("Retry 1 missed");
  assert.equal(await prompt.innerText(), second);
  assert.equal(await grid.count(), 6);
  await click(canada[second]);
  await page.getByText("1 of 1 correct").waitFor();

  await click("Type");
  await page.waitForURL(url + "capitals/canada/?mode=practice&style=type");
  await page.reload();
  await input.waitFor();
  for (let i = 0; i < 10; i++) {
    const place = await prompt.innerText();
    const answer = canada[place]
      .replace("Québec City", "quebec")
      .replace("St. John’s", "saint johns");
    await input.fill(answer);
    await input.press("Enter");
  }
  await page.getByText("10 of 10 correct").waitFor();
  const [typed, retry, match] = await savedRuns(page);
  await click("Play 3 bonus questions");
  const extras = [];
  for (let i = 0; i < 3; i++) {
    const place = await prompt.innerText();
    extras.push(place);
    await input.fill(canada[place]);
    await input.press("Enter");
  }
  assert.deepEqual(extras.sort(), [
    "Northwest Territories",
    "Nunavut",
    "Yukon",
  ]);
  await page.getByText("Bonus · 3 of 3 correct").waitFor();
  assert.deepEqual((await savedRuns(page))[0], typed);
  assert.equal(typed.modeId, "capitals-CA-type");
  assert.equal(typed.kind, "practice");
  assert.equal(retry.kind, "retry");
  assert.equal(match.found, 1);
  await link("Flags");
  await page.getByRole("button", { name: "Choose flag set" }).waitFor();
  await page.goBack();
  await input.waitFor();
  assert.equal(await progress.getAttribute("aria-valuenow"), "0");
  await page.goto(url + "capitals/us-territories/?mode=practice&style=type");
  await page.waitForURL(
    url + "capitals/us-territories/?mode=practice&style=type",
  );
  await click("Match");
  await grid.first().waitFor();
  assert.equal(await grid.count(), 5);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.keyboard.press("6");
  assert.equal(await progress.getAttribute("aria-valuenow"), "0");
  await page.keyboard.press("5");
  assert.equal(await progress.getAttribute("aria-valuenow"), "1");
  assert.deepEqual(errors, []);
  await page.close();
}
