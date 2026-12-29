import assert from "node:assert/strict";
import type { Locator } from "playwright";

export async function boundsOf(locator: Locator) {
  const box = await locator.boundingBox();
  assert.ok(box, `Expected a visible element for ${locator}`);
  return box;
}
