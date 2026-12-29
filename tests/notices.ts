import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// Check the actual files produced by npm run build and npm run offline.
const web = await readFile("dist/third-party-notices.txt", "utf8");
const offline = await readFile("dist/Which Place.html", "utf8");
function templateText(id: string) {
  const match = offline.match(
    new RegExp(`<template id="${id}">([\\s\\S]*?)</template>`),
  );
  assert.ok(match, `Missing offline ${id}`);
  return match[1].replaceAll("&lt;", "<").replaceAll("&amp;", "&");
}

const license = await readFile("LICENSE", "utf8");
assert.match(license, /^MIT License/);
assert.equal(await readFile("dist/LICENSE.txt", "utf8"), license);
assert.equal(templateText("which-place-license"), license);
const embedded = templateText("third-party-notices");

for (const file of [
  "THIRD_PARTY.md",
  "node_modules/@johnmorrisdotca/hata/NOTICE.md",
  "node_modules/lucide-react/LICENSE",
  "node_modules/@fontsource-variable/manrope/LICENSE",
  "node_modules/@fontsource-variable/fraunces/LICENSE",
  "node_modules/world-countries/LICENSE",
  "node_modules/h3-js/NOTICE",
  "node_modules/react/LICENSE",
  "node_modules/three/LICENSE",
]) {
  const text = (await readFile(file, "utf8")).trim().replaceAll("\r\n", "\n");
  assert.ok(text && web.includes(text), `Missing web notice from ${file}`);
  assert.ok(embedded.includes(text), `Missing offline notice from ${file}`);
}
for (const name of ["astro", "@astrojs/react-renderer", "@astrojs/runtime"]) {
  assert.ok(web.includes(`## ${name} `), `Missing web notice for ${name}`);
  assert.ok(!embedded.includes(`## ${name} `), `Unexpected offline ${name}`);
}
console.log("Verified web and standalone notices.");
