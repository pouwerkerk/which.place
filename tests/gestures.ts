import type { Browser } from "playwright";
import assert from "node:assert/strict";
import { zone } from "./expected-pages.ts";

// Read the terrain's actual transform after rendering. A changed screenshot
// alone can't distinguish panning from accidentally zooming into a state.
declare global {
  interface Window {
    camera: () => number[];
    near: number;
  }
}
function observeCamera(view: string) {
  localStorage.setItem("which.place.mapView", view);
  Object.defineProperty(navigator, "platform", { value: "MacIntel" });
  const gl = WebGL2RenderingContext.prototype;
  const location = gl.getUniformLocation;
  gl.getUniformLocation = function (program, name) {
    if (name === "atlas") {
      window.camera = () => {
        const read = (key: string) =>
          this.getUniform(program, location.call(this, program, key)!);
        if (view === "flat") return [...read("center"), read("scale")];
        const projection = read("projectionMatrix");
        window.near = projection[14] / (projection[10] - 1);
        const m = read("modelViewMatrix");
        // Camera direction and inverse height above a globe of radius 100.
        return [m[2], m[6], 1 / (-m[14] - 100)];
      };
    }
    return location.call(this, program, name);
  };
}

export async function checkGestures(
  browser: Browser,
  url: string,
  view: string,
) {
  const page = await browser.newPage({
    timezoneId: zone,
    hasTouch: true,
    viewport: { width: 1000, height: 700 },
    reducedMotion: "reduce",
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(observeCamera, view);
  await page.goto(url);
  await page.waitForSelector("#guess:enabled");
  await page.waitForFunction(() => window.camera?.()[2] > 0);
  const cdp = await page.context().newCDPSession(page);
  const touch = (
    type: "touchStart" | "touchEnd" | "touchMove" | "touchCancel",
    ...xs: number[]
  ) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: xs.map((x, id) => ({ x, id, y: 335 })),
    });
  const send = (
    type: string,
    ...samples: (Pick<
      WheelEventInit,
      "ctrlKey" | "deltaX" | "deltaY" | "deltaMode"
    > & { scale?: number })[]
  ) =>
    page.evaluate(
      ({ type, samples }) => {
        const target = document.elementFromPoint(500, 335);
        const options = {
          bubbles: true,
          cancelable: true,
          clientX: 500,
          clientY: 335,
        };
        return samples.every((data) => {
          const event =
            type === "wheel"
              ? new WheelEvent(type, { ...options, ...data })
              : Object.assign(new MouseEvent(type, options), data);
          target!.dispatchEvent(event);
          return event.defaultPrevented;
        });
      },
      { type, samples },
    );
  const read = () =>
    page.evaluate(async () => {
      for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
      return window.camera();
    });
  const [x, y, scale] = await read();
  if (view === "globe") {
    // At max distance (300 from the surface), a 24-bit depth buffer must
    // distinguish terrain from caps 0.06 units above it. At minimum distance
    // the near plane must still clear the atmosphere.
    const near = await page.evaluate(() => window.near);
    assert.ok(300 ** 2 / (near * 2 ** 24) < 0.06);
    assert.ok(near < 4.5);
  }
  const reset = async () => {
    await page.getByRole("button", { name: "Reset view" }).click();
    await read();
  };
  const sameScale = (next: number) =>
    assert.ok(
      Math.abs(next / scale - 1) < 0.001,
      `${view} zoomed during a drag`,
    );

  // Subtle one-pixel steps used to count as a tap on the globe.
  await touch("touchStart", 490);
  for (let i = 1; i <= 18; i++) await touch("touchMove", 490 + i);
  await touch("touchEnd");
  const [dragged, , afterDrag] = await read();
  assert.ok(dragged < x);
  sameScale(afterDrag);

  // Flick, re-contact immediately and hold the pinch still. No movement
  // from the flick should survive while the two contacts are stationary.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await touch("touchStart", 490);
  for (let i = 1; i <= 6; i++) await touch("touchMove", 490 + i * 6);
  await touch("touchEnd");
  await touch("touchStart", 450, 550);
  const [held] = await read();
  assert.ok(
    Math.abs((await read())[0] - held) < 0.00001,
    `${view} drifted during pinch`,
  );
  // Move just one contact. Moving both together can hide a lost first
  // sample because Chrome delivers a separate pointermove for each finger.
  await touch("touchMove", 434, 550);
  assert.ok(
    (await read())[2] > scale * 1.05,
    `${view} lost the first pinch movement`,
  );
  for (let i = 2; i <= 6; i++)
    await touch("touchMove", 450 - i * 8, 550 + i * 8);
  await touch("touchEnd");
  assert.ok((await read())[2] > scale * 1.2);
  assert.equal(await page.evaluate(() => visualViewport!.scale), 1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await reset();

  await touch("touchStart", 490, 510);
  await touch("touchEnd");
  sameScale((await read())[2]);
  await touch("touchStart", 490);
  await touch("touchCancel");
  await page.touchscreen.tap(500, 335);
  await page
    .getByRole("button", { name: "First letter" })
    .waitFor({ timeout: 4000 });
  await reset();

  assert.ok(await send("wheel", { deltaY: 8 }));
  const [, vertical, swipeScale] = await read();
  assert.ok(vertical < y, `${view} did not pan vertically`);
  sameScale(swipeScale);
  assert.ok(await send("wheel", { deltaX: 12, deltaY: 8 }));
  const [east, south, afterScroll] = await read();
  assert.ok(east > x && south < y, `${view} did not pan in both axes`);
  sameScale(afterScroll);
  // Deliver the first pinch and the remaining scroll momentum in the same frame.
  assert.ok(
    await send(
      "wheel",
      { deltaY: -30, ctrlKey: true },
      { deltaX: 8 },
      { deltaX: 4 },
    ),
  );
  const [pinched, , zoom] = await read();
  assert.ok(zoom > scale * 1.2);
  assert.ok(
    Math.abs(pinched - east) < 0.00001,
    `${view} kept scrolling during zoom`,
  );
  assert.ok(await send("wheel", { deltaY: 30, ctrlKey: true }));
  sameScale((await read())[2]);
  await reset();

  // WebKit sends cumulative scales even after a pause mid-pinch.
  assert.ok(await send("gesturestart", { scale: 1 }));
  assert.ok(await send("gesturechange", { scale: 1.2 }));
  await page.waitForTimeout(220);
  assert.ok(await send("gesturechange", { scale: 1.5 }));
  assert.ok(await send("gestureend", { scale: 1.5 }));
  assert.ok(Math.abs((await read())[2] / scale - 1.5) < 0.01);
  await reset();

  await send("wheel", { deltaMode: 1, deltaY: -3 });
  await page.waitForFunction((before) => window.camera()[2] > before, scale, {
    timeout: 3000,
  });
  assert.deepEqual(errors, []);
  await page.close();
}
