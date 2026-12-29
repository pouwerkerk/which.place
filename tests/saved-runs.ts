import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Run } from "../src/games/shared/run-history.ts";

// Check the persisted format independently of the game's history reader.
export const historyKey = "which.place.runs.v1";

export async function savedRuns(page: Page): Promise<Run[]> {
  const runs: unknown = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? "null"),
    historyKey,
  );
  assert.ok(Array.isArray(runs), "Expected saved run history");
  return runs;
}
