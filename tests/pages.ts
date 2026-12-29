// Check the files of a finished build, the way a crawler without JavaScript
// reads them. Run `npm run build` first.
import type { metadata } from "../src/navigation/site.ts";
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import sharp from "sharp";
import { home, pages, site } from "./expected-pages.ts";

const dist = resolve(process.argv[2] ?? "dist");
const read = (file: string) => readFile(join(dist, file), "utf8");
const exists = (file: string) => access(join(dist, file));
function capture(html: string, pattern: RegExp) {
  const match = html.match(pattern);
  assert.ok(match, `Missing HTML matching ${pattern}`);
  return match[1];
}
const attribute = (html: string, tag: string, name: string) =>
  capture(html, new RegExp(`<${tag}[^>]*\\s${name}="([^"]*)"`));
const meta = (html: string, key: string) =>
  capture(
    html,
    new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`),
  );
const decode = (text: string) =>
  text.replaceAll("&#39;", "'").replaceAll("&amp;", "&");

const sitemap = await read("sitemap.xml");
assert.deepEqual(
  [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]),
  [home, ...pages].map((page) => site + page.path),
);
assert.match(
  await read("robots.txt"),
  /^Sitemap: https:\/\/which\.place\/sitemap\.xml$/m,
);

function checkIcons(html: string) {
  assert.match(html, /<link rel="icon"[^>]*href="\/favicon\.svg"/);
  assert.match(html, /<link rel="icon"[^>]*href="\/favicon\.ico"/);
  assert.equal(
    attribute(html, 'link rel="apple-touch-icon"', "href"),
    "/apple-touch-icon.png",
  );
}
await exists("favicon.svg");
const touch = await sharp(join(dist, "apple-touch-icon.png")).metadata();
assert.deepEqual([touch.width, touch.height, touch.hasAlpha], [180, 180, false]);

// Check that each ICO directory entry points to a PNG of the advertised size.
const ico = await readFile(join(dist, "favicon.ico"));
assert.deepEqual([...ico.subarray(0, 6)], [0, 0, 1, 0, 3, 0]);
for (const [i, size] of [16, 32, 48].entries()) {
  const entry = 6 + i * 16;
  const length = ico.readUInt32LE(entry + 8);
  const start = ico.readUInt32LE(entry + 12);
  const image = await sharp(ico.subarray(start, start + length)).metadata();
  assert.deepEqual([ico[entry], ico[entry + 1]], [size, size]);
  assert.deepEqual([image.format, image.width, image.height], ["png", size, size]);
}

const titles = new Set<string>();
const descriptions = new Set<string>();
for (const page of [home, ...pages]) {
  const html = await read(page.path + "index.html");
  checkIcons(html);
  const url = site + page.path;
  assert.match(html, /^<!DOCTYPE html><html lang="en">/, page.path);

  const title = decode(capture(html, /<title>([^<]+)<\/title>/));
  const description = decode(meta(html, "description"));
  assert.ok(title.includes("Which Place"), title);
  assert.ok(title.length <= 65, title);
  assert.ok(description.length >= 70 && description.length <= 160, description);
  // The home page names no count, and Canada's is 10 provinces and 3 territories.
  if (![home.path, "/flags/canada/"].includes(page.path))
    assert.ok(description.includes(String(page.total)), description);
  titles.add(title);
  descriptions.add(description);

  assert.equal(attribute(html, 'link rel="canonical"', "href"), url);
  assert.equal(decode(meta(html, "og:title")), title);
  assert.equal(decode(meta(html, "og:description")), description);
  assert.equal(meta(html, "og:url"), url);
  assert.equal(meta(html, "og:type"), "website");
  assert.equal(meta(html, "twitter:card"), "summary_large_image");
  assert.equal(decode(meta(html, "twitter:title")), title);
  const image = meta(html, "og:image");
  assert.equal(image, `${site}/social/${page.game}.jpg`);
  assert.equal(meta(html, "twitter:image"), image);
  await exists(new URL(image).pathname);
  assert.ok(!html.includes('name="robots"'), page.path);

  const data: ReturnType<typeof metadata>["structured"] = JSON.parse(
    capture(html, /<script type="application\/ld\+json">(.+?)<\/script>/),
  );
  const app = data["@graph"].find((item) => item["@type"] === "WebApplication");
  assert.ok(app && "description" in app);
  assert.equal(app.url, url);
  assert.equal(app.description, description);
  assert.equal(app.image, image);
  assert.equal(app.applicationCategory, "GameApplication");
  const website = data["@graph"].find((item) => item["@type"] === "WebSite");
  assert.ok(website && "@id" in website);
  assert.equal(website.url, site + "/");
  assert.equal(app.isPartOf["@id"], website["@id"]);

  // Content that is in the HTML before any script runs.
  const body = html.slice(html.indexOf("<body"));
  const headings = [...body.matchAll(/<h1[^>]*>([^<]+)<\/h1>/g)];
  assert.equal(headings.length, 1, page.path);
  // The home page is the site's index, whichever map it goes on to open.
  if (page === home) {
    assert.equal(headings[0][1], "Geography quizzes");
    assert.equal(app.name, "Which Place");
    assert.ok(!/US States|50/.test(title + description), description);
  } else assert.ok(title.startsWith(decode(headings[0][1])), title);
  assert.ok(body.includes(meta(html, "description")));
  assert.match(body, /<noscript>/);
  const links = new Set(
    [...body.matchAll(/<a\b[^>]* href="(\/[^"]*)"/g)].map((m) => m[1]),
  );
  // Every page links to every quiz, and the flag pages lead home.
  for (const other of pages) assert.ok(links.has(other.path), other.path);
  if (page.game === "flags") assert.ok(links.has(home.path), page.path);
  for (const link of links) await exists(link + "index.html");

  // Each page names its own code and nothing from the other game.
  const preloads = [
    ...html.matchAll(/<link rel="modulepreload" href="\/([^"]+)">/g),
  ].map((m) => m[1]);
  assert.ok(preloads.length > 3, page.path);
  for (const file of preloads) await exists(file);
  const head = html.slice(0, html.indexOf("</head>"));
  const island = attribute(html, "astro-island", "component-url");
  assert.ok(preloads.includes(island.slice(1)), island);
  if (page.game === "flags") {
    assert.match(island, /flags-page/);
    assert.ok(
      !/earth|terrain|flat-map|map-game|-10m|-50m/.test(head),
      page.path,
    );
  } else {
    assert.match(island, /maps-page/);
    if (page.path === "/maps/canada/") {
      assert.doesNotMatch(head, /terrain|earth\.|flat-map/);
      continue;
    }
    assert.match(
      head,
      /rel="preload" as="image" href="\/terrain\/preview\.webp"/,
    );
    assert.match(head, /"globe":\["assets\/earth\./);
    assert.match(head, /"flat":\["assets\/flat-map\./);
    assert.ok(!preloads.some((file) => /flags|\.svg/.test(file)), page.path);
  }
}
assert.equal(titles.size, pages.length + 1);
assert.equal(descriptions.size, pages.length + 1);
assert.ok(titles.has("World Flags Quiz – Guess the Country | Which Place"));

// The flag pages' code must not reach the globe except by a dynamic import.
async function staticImports(file: string, seen = new Set<string>()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  const code = await read(file);
  for (const [, name] of code.matchAll(
    /(?:from|import)\s*["'`]\.\/([^"'`]+\.js)["'`]/g,
  ))
    await staticImports("assets/" + name, seen);
  return seen;
}
const flagsHtml = await read("flags/world/index.html");
const flagCode = await staticImports(
  attribute(flagsHtml, "astro-island", "component-url").slice(1),
);
let flagBytes = 0;
for (const file of flagCode) {
  const code = await read(file);
  flagBytes += code.length;
  assert.ok(!code.includes("WebGLRenderer"), file + " contains Three.js");
  assert.ok(!code.includes("ol-viewport"), file + " contains OpenLayers");
}
const mapCode = await staticImports(
  attribute(await read("index.html"), "astro-island", "component-url").slice(1),
);
for (const file of mapCode)
  assert.ok(
    !(await read(file)).includes("data-hata"),
    file + " contains flags",
  );

// Old links to the flag quizzes redirect before the map loads.
assert.match(
  await read("index.html"),
  /<head>(?:(?!modulepreload).)*location\.hash === "#flags"\) location\.replace\(flags \+ location\.search\)/s,
);

const missing = await read("404.html");
checkIcons(missing);
assert.match(missing, /<meta name="robots" content="noindex">/);
assert.ok(!missing.includes('rel="canonical"'));
assert.match(missing, /<h1[^>]*>Page not found<\/h1>/);
assert.match(missing, /href="\/maps\/world\/"/);
assert.match(missing, /href="\/"/);
assert.ok(!missing.includes("astro-island"));

console.log(
  `Checked ${pages.length + 1} pages for metadata, structured data, static content, internal links and code separation (${Math.round(flagBytes / 1024)} kB of flag page code without a map renderer).`,
);
