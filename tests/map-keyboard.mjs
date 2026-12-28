import assert from "node:assert/strict";
import { zone } from "./expected-pages.mjs";

export async function checkMapKeyboard(browser, url) {
  const page = await browser.newPage({
    timezoneId: zone,
    viewport: { width: 382, height: 580 },
    hasTouch: true,
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(12000);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const input = page.locator("#guess:enabled");
  const compact = page.locator("main[data-typing]");
  for (const view of ["flat", "globe"]) {
    await page.goto(url + "?view=" + view);
    await input.waitFor();
    assert.equal(await input.getAttribute("autocapitalize"), "none");
    assert.doesNotMatch(
      (await input.getAttribute("placeholder")) +
        (await input.getAttribute("aria-label")),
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
        const terrain = document.querySelector(".terrain");
        const borders = document.querySelector(".ol-viewport canvas");
        window.layerOffsets = [];
        new ResizeObserver(() => {
          const a = terrain.getBoundingClientRect();
          const b = borders.getBoundingClientRect();
          window.layerOffsets.push(
            Math.max(Math.abs(a.top - b.top), Math.abs(a.bottom - b.bottom)),
          );
        }).observe(document.querySelector(".flat-map"));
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
      visualViewport.dispatchEvent(new Event("resize"));
    });
    await compact.waitFor();
    assert.equal((await compact.boundingBox()).y, 200);
    assert.equal((await compact.boundingBox()).height, 270);
    assert.ok(await button("Choose game").isHidden());
    assert.ok(await page.locator(".site-footer").isHidden());
    assert.ok(await button("List").isVisible());
    assert.ok(await button("Round options").isVisible());
    const map = page.locator(view === "flat" ? ".flat-map" : ".globe-wrapper");
    assert.ok((await map.boundingBox()).height >= 180);
    const bounds = await input.boundingBox();
    assert.ok(bounds.y + bounds.height <= 470);
    await input.pressSequentially("Iowa");
    assert.match(await page.locator(".score").innerText(), /1\s*\/\s*50/);
    assert.ok(await button("Pause").isVisible());
    await input.fill("Ne");
    await page.evaluate(() => {
      delete visualViewport.height;
      delete visualViewport.offsetTop;
      visualViewport.dispatchEvent(new Event("resize"));
    });
    await compact.waitFor({ state: "hidden" });
    assert.ok(await page.locator(".site-footer").isVisible());
    assert.ok(await button("Choose game").isVisible());

    // Browsers that resize the layout viewport with the keyboard.
    await page.setViewportSize({ width: 382, height: 310 });
    await compact.waitFor();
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
  await page.close();
}
