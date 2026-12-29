// Measure page loads of a built site in Chrome, cold and warm.
//
//   node scripts/measure.ts --dir dist --pages /,/flags/world/ --out after.csv
//   node scripts/measure.ts --url https://which.place --pages /
//
// Each sample opens a new browser context, loads the page with an empty cache
// (cold), then loads it again in a second tab of the same context (warm).
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium, type BrowserContext } from "playwright";
import { serve } from "../tests/static-server.ts";

const { values: options } = parseArgs({
  options: {
    dir: { type: "string" },
    url: { type: "string" },
    pages: { type: "string", default: "/" },
    samples: { type: "string", default: "12" },
    // Chrome's "Fast 4G" preset with a 4x slower processor, or none.
    profile: { type: "string", default: "4g" },
    width: { type: "string", default: "1280" },
    height: { type: "string", default: "800" },
    out: { type: "string" },
  },
});

const server = options.dir ? await serve(resolve(options.dir)) : null;
const origin = server?.url ?? options.url;
const browser = await chromium.launch({
  channel: process.env.BROWSER || "chrome",
  args: ["--enable-unsafe-swiftshader"],
});

type Vitals = { lcp: number; cls: number; fcp: number; playable: number };
declare global {
  interface Window {
    vitals: Vitals;
  }
}
function observe() {
  const vitals: Vitals = (window.vitals = {
    lcp: 0,
    cls: 0,
    fcp: 0,
    playable: 0,
  });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) vitals.lcp = entry.startTime;
  }).observe({ type: "largest-contentful-paint", buffered: true });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries())
      if (
        "hadRecentInput" in entry &&
        !entry.hadRecentInput &&
        "value" in entry &&
        typeof entry.value === "number"
      )
        vitals.cls += entry.value;
  }).observe({ type: "layout-shift", buffered: true });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries())
      if (entry.name === "first-contentful-paint") vitals.fcp = entry.startTime;
  }).observe({ type: "paint", buffered: true });
  // The answer field of a map, or the first flag choice, accepts input.
  const playable = "#guess:enabled, .flag-grid button:enabled";
  (function poll() {
    if (document.querySelector(playable)) vitals.playable = performance.now();
    else requestAnimationFrame(poll);
  })();
}

async function load(context: BrowserContext, path: string) {
  const page = await context.newPage();
  const client = await context.newCDPSession(page);
  await client.send("Network.enable");
  if (options.profile === "4g") {
    await client.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 165,
      downloadThroughput: (9_000_000 / 8) * 0.9,
      uploadThroughput: (1_500_000 / 8) * 0.9,
    });
    await client.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  }
  const kinds = new Map<string, string>();
  const bytes = { js: 0, total: 0, requests: 0, cached: 0 };
  client.on("Network.responseReceived", ({ requestId, type, response }) => {
    kinds.set(requestId, type);
    if (response.fromDiskCache) bytes.cached++;
  });
  client.on("Network.loadingFinished", ({ requestId, encodedDataLength }) => {
    bytes.requests++;
    bytes.total += encodedDataLength;
    if (kinds.get(requestId) === "Script") bytes.js += encodedDataLength;
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(observe);
  await page.goto(origin + path, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.vitals.playable > 0, null, {
    timeout: 60_000,
  });
  // Transfer totals when the game accepts input, then for the whole page.
  const atPlayable = { ...bytes };
  await page.waitForLoadState("networkidle", { timeout: 60_000 });
  const vitals = await page.evaluate(() => ({
    ...window.vitals,
    ttfb: (
      performance.getEntriesByType(
        "navigation",
      )[0] as PerformanceNavigationTiming
    ).responseStart,
  }));
  await page.close();
  return {
    ttfb_ms: vitals.ttfb,
    fcp_ms: vitals.fcp,
    lcp_ms: vitals.lcp,
    cls: vitals.cls,
    playable_ms: vitals.playable,
    js_bytes_at_playable: atPlayable.js,
    bytes_at_playable: atPlayable.total,
    js_bytes: bytes.js,
    total_bytes: bytes.total,
    requests: bytes.requests,
    from_cache: bytes.cached,
    errors: errors.length,
  };
}

type Metrics = Awaited<ReturnType<typeof load>>;
const rows: (Metrics & { page: string; sample: number; cache: string })[] = [];
try {
  for (const path of options.pages.split(",")) {
    for (let sample = 1; sample <= Number(options.samples); sample++) {
      const context = await browser.newContext({
        // The home page opens the US States map for this time zone.
        timezoneId: "America/Chicago",
        viewport: {
          width: Number(options.width),
          height: Number(options.height),
        },
      });
      for (const cache of ["cold", "warm"])
        rows.push({
          page: path,
          sample,
          cache,
          ...(await load(context, path)),
        });
      await context.close();
    }
  }
} finally {
  await browser.close();
  await server?.close();
}

const columns = Object.keys(rows[0]) as (keyof (typeof rows)[number])[];
const csv = [
  columns.join(","),
  ...rows.map((row) =>
    columns
      .map((c) =>
        typeof row[c] === "number" ? Math.round(row[c] * 1000) / 1000 : row[c],
      )
      .join(","),
  ),
].join("\n");
if (options.out) await writeFile(options.out, csv + "\n");

const median = (values: number[]) => {
  const sorted = values.slice().sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
};
for (const path of options.pages.split(","))
  for (const cache of ["cold", "warm"]) {
    const group = rows.filter((r) => r.page === path && r.cache === cache);
    const summary: Record<string, string | number> = {
      page: path,
      cache,
      samples: group.length,
    };
    for (const column of columns) {
      if (column === "page" || column === "cache" || column === "sample")
        continue;
      summary[column] =
        Math.round(median(group.map((r) => r[column])) * 1000) / 1000;
    }
    console.log(JSON.stringify(summary));
  }
