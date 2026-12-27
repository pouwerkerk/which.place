import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// Check the actual files produced by npm run build and npm run offline.
const web = await readFile("dist/third-party-notices.txt", "utf8");
const offline = await readFile("dist/Which Place.html", "utf8");
const template = offline.match(
  /<template id="third-party-notices">([\s\S]*?)<\/template>/,
);
assert.ok(template, "Offline notices are missing");
assert.equal(
  template[1].replaceAll("&lt;", "<").replaceAll("&amp;", "&") === web,
  true,
  "Offline and web notices must match",
);
for (const file of [
  "THIRD_PARTY.md",
  "node_modules/@johnmorrisdotca/hata/NOTICE.md",
  "node_modules/lucide-react/LICENSE",
  "node_modules/@fontsource-variable/manrope/LICENSE",
  "node_modules/@fontsource-variable/fraunces/LICENSE",
  "node_modules/world-countries/LICENSE",
  "node_modules/h3-js/NOTICE",
]) {
  const text = (await readFile(file, "utf8")).trim().replaceAll("\r\n", "\n");
  assert.ok(text && web.includes(text), `Missing notice from ${file}`);
}
console.log("Verified web and standalone notices.");
