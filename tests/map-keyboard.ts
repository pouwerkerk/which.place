import { boundsOf } from "./bounds.ts";
import type { Browser } from "playwright";
import assert from "node:assert/strict";
import { zone } from "./expected-pages.ts";

declare global {
  interface Window {
    preventedPan?: boolean;
    layerOffsets: number[];
  }
}

export async function checkMapKeyboard(browser: Browser, url: string) {
  const page = await browser.newPage({
    timezoneId: zone,
    viewport: { width: 382, height: 580 },
    hasTouch: true,
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(12000);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const input = page.locator("#guess:enabled");
  const compact = page.locator("main[data-typing]");
  const policy = () =>
    page.locator('meta[name="viewport"]').getAttribute("content");
  for (const view of ["flat", "globe"]) {
    await page.goto(url + "?view=" + view);
    await input.waitFor();
    assert.ok(await input.evaluate((el) => el !== document.activeElement));
    assert.match((await policy())!, /resizes-visual/);
    assert.equal(await input.getAttribute("autocapitalize"), "none");
    assert.doesNotMatch(
      ((await input.getAttribute("placeholder")) ?? "") +
        ((await input.getAttribute("aria-label")) ?? ""),
      /name|state|country/i,
    );
    // Safari pans to the old field position on native focus after a tap.
    // Verify the touch already requested focus without that scroll.
    await input.evaluate((field) => {
      const focus = field.focus.bind(field);
      field.focus = (options) => {
        window.preventedPan = options?.preventScroll;
        focus(options);
      };
    });
    if (view === "flat") {
      await page.locator(".ol-viewport canvas").waitFor();
      await page.evaluate(() => {
        // Check the first layout after each change, before the next map draw.
        const terrain = document.querySelector(".terrain")!;
        const borders = document.querySelector(".ol-viewport canvas")!;
        window.layerOffsets = [];
        new ResizeObserver(() => {
          const a = terrain.getBoundingClientRect();
          const b = borders.getBoundingClientRect();
          window.layerOffsets.push(
            Math.max(Math.abs(a.top - b.top), Math.abs(a.bottom - b.bottom)),
          );
        }).observe(document.querySelector(".flat-map")!);
      });
    }
    await input.tap();
    assert.equal(await page.evaluate(() => window.preventedPan), true);
    // Emulate Safari moving and shrinking only the visual viewport.
    await page.evaluate(() => {
      Object.defineProperties(visualViewport, {
        height: { value: 270, configurable: true },
        offsetTop: { value: 200, configurable: true },
      });
      visualViewport!.dispatchEvent(new Event("resize"));
    });
    await compact.waitFor();
    assert.equal((await boundsOf(compact)).y, 200);
    assert.equal((await boundsOf(compact)).height, 270);
    assert.ok(await button("Choose game").isHidden());
    assert.ok(await page.locator(".site-footer").isHidden());
    assert.ok(await button("List").isVisible());
    assert.ok(await button("Round options").isVisible());
    const map = page.locator(view === "flat" ? ".flat-map" : ".globe-wrapper");
    const bounds = await boundsOf(input);
    const list = await boundsOf(button("List"));
    assert.ok(bounds.y > list.y + list.height);
    assert.ok(bounds.y + bounds.height < 200 + 270 / 2);
    const area = await boundsOf(map);
    assert.ok(area.y + area.height / 2 > bounds.y + bounds.height);
    assert.ok(area.y + area.height >= 470);
    // Browse without dismissing the keyboard, scoring or starting the clock.
    const west = button("Find a missing place to the west");
    const east = button("Find a missing place to the east");
    await input.fill("Io");
    await west.tap();
    assert.equal(await input.inputValue(), "Io");
    assert.ok(await input.evaluate((el) => el === document.activeElement));
    assert.ok(await button("First letter").isVisible());
    assert.equal(
      await page.locator("#guess-cue").innerText(),
      "Name any state",
    );
    assert.equal(
      await button("First letter").getAttribute("aria-describedby"),
      "hint-target",
    );
    assert.equal(
      await button("Reveal place").getAttribute("aria-describedby"),
      "hint-target",
    );
    assert.ok(await button("Start").isVisible());
    assert.equal(await page.locator(".score strong").innerText(), "0");
    await input.fill("");
    await button("First letter").tap();
    assert.equal(await input.inputValue(), "M"); // Maine
    await east.tap();
    assert.equal(await input.inputValue(), "");
    await button("First letter").tap();
    assert.equal(await input.inputValue(), "A"); // Alaska
    await input.fill("");
    await input.pressSequentially("Iowa");
    assert.match(await page.locator(".score").innerText(), /1\s*\/\s*50/);
    assert.ok(await button("Pause").isVisible());
    // Starting the next state immediately must keep its first letters.
    await input.pressSequentially("WashingtonNe");
    assert.equal(await input.inputValue(), "Ne");
    const toast = page.locator(".guess-overlay .answer-toast");
    assert.equal(await toast.innerText(), "Washington");
    const confirmation = await boundsOf(toast);
    assert.ok(confirmation.y + confirmation.height <= 470);

    // Change only the visual height while the same field stays focused.
    for (const height of [360, 359, 411]) {
      await page.evaluate((value) => {
        Object.defineProperty(visualViewport, "height", {
          value,
          configurable: true,
        });
        visualViewport!.dispatchEvent(new Event("resize"));
      }, height);
      await page.waitForFunction(
        (h) => document.querySelector("main")!.offsetHeight === h,
        height,
      );
      const field = await boundsOf(input);
      const middle = 200 + height / 2;
      assert.ok(
        height < 360 ? field.y + field.height < middle : field.y > middle,
      );
      assert.ok(field.y + field.height <= 200 + height);
      assert.ok(await input.evaluate((el) => el === document.activeElement));
      assert.equal(await input.inputValue(), "Ne");
    }
    await page.evaluate(() => {
      Reflect.deleteProperty(visualViewport!, "height");
      Reflect.deleteProperty(visualViewport!, "offsetTop");
      visualViewport!.dispatchEvent(new Event("resize"));
    });
    await compact.waitFor({ state: "hidden" });
    assert.ok(await page.locator(".site-footer").isVisible());
    assert.ok(await button("Choose game").isVisible());

    // Browsers that resize the layout viewport with the keyboard.
    await page.setViewportSize({ width: 382, height: 310 });
    await compact.waitFor();
    assert.ok((await boundsOf(input)).y < 100);
    await button("Round options").tap();
    await compact.waitFor({ state: "hidden" });
    await page.setViewportSize({ width: 382, height: 580 });
    if (view === "flat") {
      const offsets = await page.evaluate(() => window.layerOffsets);
      assert.ok(
        offsets.length >= 3 && offsets.every((px) => px < 1),
        offsets.join(", "),
      );
    }
    await button("Choose map").tap();
    await page.getByRole("dialog", { name: "Choose game" }).waitFor();
    await page.keyboard.press("Escape");
    await button("Round options").tap();
    await button("Play flags").tap();
    await button("Cancel").tap();
    assert.equal(await input.inputValue(), "Ne");
  }
  await page.goto(url + "?view=flat&mode=practice");
  await input.tap();
  await page.setViewportSize({ width: 382, height: 311 });
  await compact.waitFor();
  const locate = button("Locate a missing place");
  const action = await boundsOf(locate);
  const score = await boundsOf(button("List"));
  assert.ok(action.x > score.x + score.width);
  assert.ok(
    action.x + action.width < (await boundsOf(button("Round options"))).x,
  );
  assert.ok(action.y + action.height < (await boundsOf(input)).y);
  await locate.tap();
  await button("First letter").tap();
  await compact.waitFor();
  assert.equal((await input.inputValue()).length, 1);
  await button("Round options").tap();
  await page.setViewportSize({ width: 382, height: 580 });
  await button("Play flags").tap();
  await page.locator(".flag-grid").waitFor();
  assert.match((await policy())!, /resizes-content/);
  await page.close();
}
