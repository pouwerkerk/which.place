import type { Browser, Page } from "playwright";
import assert from "node:assert/strict";

// Playwright keeps every page focused, so send the events a browser would.
const blur = (page: Page) =>
  page.evaluate(() => {
    window.dispatchEvent(new Event("blur"));
  });
const hide = (page: Page) =>
  page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
    Reflect.deleteProperty(document, "hidden");
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
  });

export async function checkLeaving(browser: Browser, url: string) {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(8000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const notice = page.getByRole("dialog", { name: "Round paused" });
  const guess = page.locator("#guess:enabled");
  const time = page.locator(".time");
  const resume = async () => {
    await notice.getByRole("button", { name: "Resume round" }).click();
    await notice.waitFor({ state: "hidden" });
  };
  const toggle = async () => {
    await button("Round options").click();
    await page.getByLabel("Pause when I leave").click();
    await button("Close").click();
  };
  try {
    await page.goto(url + "maps/us-states/?view=list");
    await guess.waitFor();
    // Nothing to pause before the first answer.
    await blur(page);
    assert.equal(await notice.count(), 0);
    await guess.fill("Texas");
    await guess.fill("Calif");
    await hide(page);
    await notice.waitFor();
    // Coming back is not enough to restart the clock.
    const stopped = await time.innerText();
    await page.waitForTimeout(1300);
    assert.equal(await time.innerText(), stopped);
    assert.ok(await notice.isVisible());
    await resume();
    assert.equal(await guess.inputValue(), "Calif");
    assert.ok(await guess.evaluate((el) => document.activeElement === el));
    assert.ok(await button("Pause").isVisible());

    await blur(page);
    await page.keyboard.press("Escape");
    await notice.waitFor({ state: "hidden" });
    await button("Pause").waitFor();
    await blur(page);
    // Ignore the click that focuses the window, then accept a later one.
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await notice.dispatchEvent("click");
    assert.ok(await notice.isVisible());
    await page.waitForTimeout(350);
    await page.mouse.click(5, 5);
    await notice.waitFor({ state: "hidden" });

    // A manual pause keeps its own screen.
    await button("Pause").click();
    await blur(page);
    assert.equal(await notice.count(), 0);
    await button("Resume round").click();

    // The notice waits for a pending choice, even across two dialogs.
    await button("Round options").click();
    await blur(page);
    assert.equal(await notice.count(), 0);
    await button("Reset").click();
    const confirm = page.getByRole("dialog", { name: "Start over?" });
    await confirm.waitFor();
    await page.waitForTimeout(100);
    assert.equal(await notice.count(), 0);
    await button("Cancel").click();
    await notice.waitFor();
    await resume();
    await button("Next missing place").click();
    await button("Reveal place").click();
    await blur(page);
    await button("Reveal").click();
    assert.match(await page.locator(".answer-rows").innerText(), /Alabama/);
    await button("Pause").waitFor();
    assert.equal(await notice.count(), 0);

    await toggle();
    await blur(page);
    assert.ok(await button("Pause").isVisible());
    await page.reload();
    await guess.fill("Texas");
    await hide(page);
    assert.ok(await button("Pause").isVisible());
    await toggle();
    await blur(page);
    await notice.waitFor();
    await resume();

    // Practice has no clock to stop.
    await page.goto(url + "maps/us-states/?view=list&mode=practice");
    await guess.fill("Texas");
    await blur(page);
    assert.equal(await notice.count(), 0);

    for (const game of ["flags", "capitals"]) {
      await page.goto(url + game + "/us-states/?style=type");
      const input = page.locator(".flag-form input");
      await input.fill("wrong");
      await input.press("Enter");
      const next = page.locator(".flag-footer .advance");
      await next.waitFor();
      await blur(page);
      await notice.waitFor();
      // Longer than the whole three-second countdown.
      await page.waitForTimeout(3300);
      await resume();
      await next.click();
      await input.fill("New");
      await blur(page);
      await notice.waitFor();
      await resume();
      assert.equal(await input.inputValue(), "New", game);
    }

    // A blocked store still keeps the choice across rounds in this tab.
    await page.evaluate(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new Error("Blocked");
        },
      });
    });
    await toggle();
    await button("Round options").click();
    await button("Reset").click();
    await button("Reset round").click();
    await page.locator(".flag-form input").fill("wrong");
    await blur(page);
    assert.equal(await notice.count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
