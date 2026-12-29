import assert from "node:assert/strict";
import { build } from "vite";

export async function checkMapSelection(browser) {
  const [{ output }] = await build({
    configFile: false,
    logLevel: "error",
    define: { "process.env.NODE_ENV": '"development"' },
    build: {
      write: false,
      lib: {
        entry: "tests/fixtures/map-selection.js",
        formats: ["iife"],
        name: "fixture",
      },
    },
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addScriptTag({ content: output[0].code });
  const nextImport = () => page.waitForFunction(() => requests.shift());
  const fail = async () => (await nextImport()).evaluate((job) => job.reject());
  const succeed = async (data) =>
    (await nextImport()).evaluate((job, data) => job.resolve(data), data);
  const afterRender = () =>
    page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        ),
    );
  const ready = () => page.waitForFunction(() => !map.loading && !map.failure);
  const results = () => page.evaluate(() => window.results());

  // The first failure has nothing to fall back to.
  await fail();
  await page.waitForFunction(() => map.failure);
  assert.equal(await page.evaluate(() => !!map.failure.dismiss), false);
  await page.evaluate(() => map.failure.retry());
  await succeed([{ name: "Maine" }]);
  await ready();
  assert.deepEqual(await results(), ["States", false, 1, []]);

  // Failure leaves the active round alone. Retry keeps both picker settings.
  await page.evaluate(() => map.select({ mode: africa, practice: true }));
  await fail();
  await page.waitForFunction(() => map.failure?.label === "Africa");
  assert.deepEqual(await results(), ["States", false, 1, []]);
  await page.evaluate(() => map.failure.retry());
  await succeed([
    { name: "Kenya", continent: "Africa" },
    { name: "France", continent: "Europe" },
  ]);
  await ready();
  assert.deepEqual(await results(), ["Africa", true, 2, ["Africa"]]);

  // A history arrival reuses the sorted atlas without pushing an address.
  await page.evaluate(() => {
    window.atlas = map.all;
    arrive(europe);
  });
  await page.waitForFunction(() => map.mode === europe);
  assert.ok(
    await page.evaluate(
      () =>
        map.all === atlas &&
        map.regions.length === 1 &&
        map.regions[0] === atlas[0] &&
        atlas[0].name === "France",
    ),
  );
  assert.deepEqual(await results(), ["Europe", true, 3, ["Africa"]]);

  await page.evaluate(() => map.select({ mode: states, practice: false }));
  await fail();
  await page.waitForFunction(() => map.failure?.label === "States");
  await page.evaluate(() => map.failure.dismiss());
  await ready();
  assert.deepEqual(await results(), ["Europe", true, 3, ["Africa"]]);

  // Forward reverses a pending Back. Its late rejection cannot revive the
  // error, start a second Europe round or push another address.
  await page.evaluate(() => arrive(states));
  const back = await nextImport();
  await page.evaluate(() => arrive(europe));
  await ready();
  await back.evaluate((job) => job.reject());
  await afterRender();
  assert.equal(await page.evaluate(() => map.failure), null);
  assert.deepEqual(await results(), ["Europe", true, 3, ["Africa"]]);

  // A newer route wins even when the earlier picker import resolves last.
  await page.evaluate(() => map.select({ mode: canada, practice: false }));
  const picker = await nextImport();
  await page.evaluate(() => arrive(states));
  await succeed([{ name: "Maine" }]);
  await ready();
  assert.deepEqual(await results(), ["States", true, 4, ["Africa"]]);
  await picker.evaluate((job) => job.resolve([{ name: "Ontario" }]));
  await afterRender();
  assert.deepEqual(await results(), ["States", true, 4, ["Africa"]]);
  assert.deepEqual(errors, []);
  await page.close();
}
