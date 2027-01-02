import { boundsOf } from "./bounds.ts";
import type { Browser } from "playwright";
import assert from "node:assert/strict";

export async function checkAnswerList(browser: Browser, url: string) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
  });
  const requests: string[] = [];
  const errors: string[] = [];
  page.on("request", (r) => requests.push(new URL(r.url()).pathname));
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(8000);
  const sheet = page.locator(".answer-rows");
  const rows = sheet.locator("li");
  const guess = page.locator("#guess:enabled");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const score = page.locator(".score strong");
  const columnSizes = () =>
    rows.evaluateAll((items: HTMLElement[]) => {
      const sizes = new Map<number, number>();
      for (const { offsetLeft } of items)
        sizes.set(offsetLeft, (sizes.get(offsetLeft) ?? 0) + 1);
      return [...sizes.values()];
    });
  const visible = () =>
    page.waitForFunction(() => {
      const row = document
        .querySelector(".answer-rows [data-new]")
        ?.getBoundingClientRect();
      const list = document
        .querySelector(".answer-rows")!
        .getBoundingClientRect();
      return (
        row &&
        row.top >= list.top - 1 &&
        row.bottom <= list.bottom + 1 &&
        document.querySelector(".progress-header")!.getBoundingClientRect()
          .top >= 0 &&
        document.querySelector("#guess")!.getBoundingClientRect().bottom <=
          innerHeight
      );
    });
  const switchView = async (name: string) => {
    await button("Round options").click();
    await page
      .getByRole("group", { name: "Map view" })
      .getByRole("button", { name, exact: true })
      .click();
    await guess.waitFor();
  };
  try {
    await page.goto(url + "maps/world/?view=list");
    await guess.waitFor();
    assert.equal(await rows.count(), 194);
    assert.equal((await columnSizes()).length, 4);
    assert.doesNotMatch(await sheet.innerHTML(), /Zimbabwe|Afghanistan/);
    await guess.pressSequentially("Zimbabwe");
    await visible();
    assert.match((await rows.last().textContent()) ?? "", /Zimbabwe/);
    assert.ok(await sheet.evaluate((el) => el.scrollTop > 0));

    for (const height of [310, 457]) {
      await page.setViewportSize({ width: 382, height });
      await page
        .locator(
          height < 360 ? '[data-typing="top"]' : '[data-typing="bottom"]',
        )
        .waitFor();
      assert.deepEqual(await columnSizes(), [194]);
      await visible();
    }
    await guess.fill("Afghanistan");
    await visible();
    assert.match((await rows.first().textContent()) ?? "", /Afghanistan/);
    assert.equal(await score.innerText(), "2");

    await guess.blur();
    await page.setViewportSize({ width: 720, height: 395 });
    await page.locator(".app:not([data-typing])").waitFor();
    const flags = await boundsOf(page.locator(".game-link"));
    const progress = await boundsOf(page.locator(".progress-header"));
    assert.ok(flags.y + flags.height <= (await boundsOf(sheet)).y);
    assert.ok(
      progress.x + progress.width <=
        (await boundsOf(page.locator(".guess-overlay form"))).x,
    );
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(url + "maps/canada/");
    await guess.waitFor();
    assert.deepEqual(await columnSizes(), [5, 5]);
    await page.setViewportSize({ width: 390, height: 780 });
    assert.deepEqual(await columnSizes(), [10]);
    await page.setViewportSize({ width: 1280, height: 800 });
    await guess.fill("Yukon");
    assert.match((await rows.last().textContent()) ?? "", /Yukon.*Bonus/);
    assert.equal(await score.innerText(), "0");
    await button("Previous missing place").click();
    await button("First letter").click();
    assert.equal(await guess.inputValue(), "S");
    await guess.pressSequentially("askatchewan");
    await button("Next missing place").click();
    await button("Reveal place").click();
    await button("Reveal").click();
    assert.match((await rows.first().textContent()) ?? "", /Alberta/);
    assert.equal(await score.innerText(), "1");
    await button("Round options").click();
    await button("Finish & show answers").click();
    await button("Finish").click();
    await button("Practice missed places").waitFor();
    assert.equal(await sheet.locator(".blank").count(), 0);
    await button("Practice missed places").click();
    assert.equal(await sheet.locator(".blank").count(), 9);
    assert.deepEqual(await columnSizes(), [5, 4]);

    await page.goto(url + "maps/north-america/?view=list");
    await guess.waitFor();
    assert.deepEqual(await columnSizes(), [8, 8, 7]);

    await page.goto(url + "maps/us-states/?view=list");
    await guess.fill("District of Columbia");
    await guess.fill("California");
    assert.match(
      (await rows.nth(8).textContent()) ?? "",
      /District of Columbia.*Bonus/,
    );
    assert.match((await rows.last().textContent()) ?? "", /^50/);
    assert.equal(await score.innerText(), "1");
    assert.deepEqual(
      requests.filter((path) => /terrain|earth\.|flat-map/.test(path)),
      [],
    );
    await guess.fill("Tex");
    await switchView("Flat map");
    assert.equal(await sheet.count(), 0);
    await switchView("List");
    assert.equal(await guess.inputValue(), "Tex");
    await guess.focus();
    await page.keyboard.type("as");
    assert.equal(await score.innerText(), "2");
    assert.ok(await button("Pause").isVisible());
    assert.match(page.url(), /view=list/);
    await page.goto(url + "maps/europe/");
    await guess.waitFor();
    assert.equal(await rows.count(), 45);
    await guess.pressSequentially("Uk");
    assert.equal(await guess.inputValue(), "");
    assert.equal(await score.innerText(), "1");
    assert.match(await sheet.innerText(), /United Kingdom/);
    await guess.pressSequentially("raine");
    assert.equal(await guess.inputValue(), "");
    assert.equal(await score.innerText(), "2");
    assert.match(await sheet.innerText(), /Ukraine/);

    // Selection points the hints at one country. Guesses still cover the round.
    await page.goto(url + "maps/africa/?view=list");
    await guess.fill("South Africa");
    const southAfrica = await rows.evaluateAll((items) =>
      items.findIndex((row) => row.textContent?.includes("South Africa")),
    );
    assert.ok(southAfrica >= 0);
    await page.reload();
    await guess.fill("Zimbabw");
    await rows.first().getByRole("button").click();
    await rows.nth(southAfrica).getByRole("button").click();
    assert.equal(await guess.inputValue(), "Zimbabw");
    assert.equal(
      await page.locator("#guess-cue").innerText(),
      "Name any country",
    );
    assert.equal(await guess.getAttribute("aria-describedby"), "guess-cue");
    await switchView("Flat map");
    await guess.press("End");
    await guess.pressSequentially("e");
    assert.equal(await guess.inputValue(), "");
    assert.equal(await score.innerText(), "1");
    assert.equal(await page.locator(".answer-toast").innerText(), "Zimbabwe");
    await button("First letter").click();
    assert.equal(await guess.inputValue(), "S");
    await button("Reveal place").click();
    await button("Cancel").click();
    await guess.fill("South Africa");
    assert.equal(await score.innerText(), "2");
    assert.equal(await page.locator("#guess-cue").count(), 0);

    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
