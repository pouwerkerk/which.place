import type { Sample } from "./fixtures/map-selection.ts";
import type { Browser } from "playwright";
import assert from "node:assert/strict";
import { build } from "vite";

export async function checkMapSelection(browser: Browser) {
  const result = await build({
    configFile: false,
    logLevel: "error",
    define: { "process.env.NODE_ENV": '"development"' },
    build: {
      write: false,
      lib: {
        entry: "tests/fixtures/map-selection.ts",
        formats: ["iife"],
        name: "fixture",
      },
    },
  });
  assert.ok(Array.isArray(result));
  const [{ output }] = result;
  assert.equal(output[0].type, "chunk");
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addScriptTag({ content: output[0].code });
  const nextImport = () =>
    page.waitForFunction(() => window.selection.requests.shift()!);
  const fail = async () => (await nextImport()).evaluate((job) => job.reject());
  const succeed = async (data: Sample[]) =>
    (await nextImport()).evaluate((job, data) => job.resolve(data), data);
  const afterRender = () =>
    page.evaluate(
      () =>
        new Promise<void>((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done())),
        ),
    );
  const ready = () =>
    page.waitForFunction(
      () => !window.selection.map.loading && !window.selection.map.failure,
    );
  const results = () => page.evaluate(() => window.selection.results());

  // The first failure has nothing to fall back to.
  await fail();
  await page.waitForFunction(() => window.selection.map.failure);
  assert.equal(
    await page.evaluate(() => !!window.selection.map.failure?.dismiss),
    false,
  );
  await page.evaluate(() => window.selection.map.failure!.retry());
  await succeed([{ name: "Maine" }]);
  await ready();
  assert.deepEqual(await results(), ["States", false, 1, []]);

  // Failure leaves the active round alone. Retry keeps both picker settings.
  await page.evaluate(() =>
    window.selection.map.select({
      mode: window.selection.africa,
      practice: true,
    }),
  );
  await fail();
  await page.waitForFunction(
    () => window.selection.map.failure?.label === "Africa",
  );
  assert.deepEqual(await results(), ["States", false, 1, []]);
  await page.evaluate(() => window.selection.map.failure!.retry());
  await succeed([
    { name: "Kenya", continent: "Africa" },
    { name: "France", continent: "Europe" },
  ]);
  await ready();
  assert.deepEqual(await results(), ["Africa", true, 2, ["Africa"]]);

  // A history arrival reuses the sorted atlas without pushing an address.
  const atlas = await page.evaluateHandle(() => window.selection.map.all);
  await page.evaluate(() => window.selection.arrive(window.selection.europe));
  await page.waitForFunction(
    () => window.selection.map.mode === window.selection.europe,
  );
  assert.ok(
    await atlas.evaluate((original) => {
      const { map } = window.selection;
      return (
        map.all === original &&
        map.regions.length === 1 &&
        map.regions[0] === original[0] &&
        original[0].name === "France"
      );
    }),
  );
  assert.deepEqual(await results(), ["Europe", true, 3, ["Africa"]]);

  await page.evaluate(() =>
    window.selection.map.select({
      mode: window.selection.states,
      practice: false,
    }),
  );
  await fail();
  await page.waitForFunction(
    () => window.selection.map.failure?.label === "States",
  );
  await page.evaluate(() => window.selection.map.failure!.dismiss!());
  await ready();
  assert.deepEqual(await results(), ["Europe", true, 3, ["Africa"]]);

  // Forward reverses a pending Back. Its late rejection cannot revive the
  // error, start a second Europe round or push another address.
  await page.evaluate(() => window.selection.arrive(window.selection.states));
  const back = await nextImport();
  await page.evaluate(() => window.selection.arrive(window.selection.europe));
  await ready();
  await back.evaluate((job) => job.reject());
  await afterRender();
  assert.equal(await page.evaluate(() => window.selection.map.failure), null);
  assert.deepEqual(await results(), ["Europe", true, 3, ["Africa"]]);

  // A newer route wins even when the earlier picker import resolves last.
  await page.evaluate(() =>
    window.selection.map.select({
      mode: window.selection.canada,
      practice: false,
    }),
  );
  const picker = await nextImport();
  await page.evaluate(() => window.selection.arrive(window.selection.states));
  await succeed([{ name: "Maine" }]);
  await ready();
  assert.deepEqual(await results(), ["States", true, 4, ["Africa"]]);
  await picker.evaluate((job) => job.resolve([{ name: "Ontario" }]));
  await afterRender();
  assert.deepEqual(await results(), ["States", true, 4, ["Africa"]]);
  assert.deepEqual(errors, []);
  await page.close();
}
