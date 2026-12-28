// Check the files of a finished build, the way a crawler without JavaScript
// reads them. Run `npm run build` first.
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { moved, pages, site } from "./expected-pages.mjs";

const dist = resolve(process.argv[2] ?? "dist");
const read = (file) => readFile(join(dist, file), "utf8");
const exists = (file) => access(join(dist, file));
const attribute = (html, tag, name) =>
  html.match(new RegExp(`<${tag}[^>]*\\s${name}="([^"]*)"`))?.[1];
const meta = (html, key) =>
  html.match(
    new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`),
  )?.[1];
const decode = (text) => text.replaceAll("&#39;", "'").replaceAll("&amp;", "&");

const sitemap = await read("sitemap.xml");
assert.deepEqual(
  [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]),
  pages.map((page) => site + page.path),
);
assert.match(
  await read("robots.txt"),
  /^Sitemap: https:\/\/which\.place\/sitemap\.xml$/m,
);

const titles = new Set();
const descriptions = new Set();
for (const page of pages) {
  const html = await read(page.path + "index.html");
  const url = site + page.path;
  assert.match(html, /^<!DOCTYPE html><html lang="en">/, page.path);

  const title = decode(html.match(/<title>([^<]+)<\/title>/)[1]);
  const description = decode(meta(html, "description"));
  assert.ok(title.includes("Which Place"), title);
  assert.ok(title.length <= 65, title);
  assert.ok(description.length >= 70 && description.length <= 160, description);
  // The home page names no count, and Canada's is 10 provinces and 3 territories.
  if (!["/", "/flags/canada/"].includes(page.path))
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

  const data = JSON.parse(
    html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1],
  );
  const app = data["@graph"].find((item) => item["@type"] === "WebApplication");
  assert.equal(app.url, url);
  assert.equal(app.description, description);
  assert.equal(app.image, image);
  assert.equal(app.applicationCategory, "GameApplication");
  const website = data["@graph"].find((item) => item["@type"] === "WebSite");
  assert.equal(website.url, site + "/");
  assert.equal(app.isPartOf["@id"], website["@id"]);

  // Content that is in the HTML before any script runs.
  const body = html.slice(html.indexOf("<body"));
  const headings = [...body.matchAll(/<h1[^>]*>([^<]+)<\/h1>/g)];
  assert.equal(headings.length, 1, page.path);
  if (page.path !== "/")
    assert.ok(title.startsWith(decode(headings[0][1])), title);
  assert.ok(
    body.includes(html.match(/<meta name="description" content="([^"]*)"/)[1]),
  );
  assert.match(body, /<noscript>/);
  const links = new Set(
    [...body.matchAll(/<a\b[^>]* href="(\/[^"]*)"/g)].map((m) => m[1]),
  );
  // Every page links to every page, each at its one address.
  for (const other of pages) assert.ok(links.has(other.path), other.path);
  for (const link of links) await exists(link + "index.html");
  for (const { from } of moved) assert.ok(!html.includes(from), page.path);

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
    assert.match(
      head,
      /rel="preload" as="image" href="\/terrain\/preview\.webp"/,
    );
    assert.match(head, /"globe":\["assets\/earth\./);
    assert.match(head, /"flat":\["assets\/flat-map\./);
    assert.ok(!preloads.some((file) => /flags|\.svg/.test(file)), page.path);
  }
}
assert.equal(titles.size, pages.length);
assert.equal(descriptions.size, pages.length);
assert.ok(titles.has("World Flags Quiz – Guess the Country | Which Place"));

// The flag pages' code must not reach the globe except by a dynamic import.
async function staticImports(file, seen = new Set()) {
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

// A page that moved says where to, with and without JavaScript, and is not
// offered to search engines as a page of its own.
for (const { from, to } of moved) {
  const html = await read(from + "index.html");
  assert.equal(attribute(html, 'link rel="canonical"', "href"), site + to);
  assert.match(
    html,
    new RegExp(`<meta http-equiv="refresh" content="0; url=${to}">`),
  );
  assert.match(
    html,
    /location\.replace\(to \+ location\.search \+ location\.hash\)/,
  );
  assert.match(html, new RegExp(`<a href="${to}">`));
  assert.ok(!html.includes("astro-island"), from);
  assert.ok(!html.includes("og:url"), from);
  assert.ok(!sitemap.includes(from), from);
}

const missing = await read("404.html");
assert.match(missing, /<meta name="robots" content="noindex">/);
assert.ok(!missing.includes('rel="canonical"'));
assert.match(missing, /<h1[^>]*>Page not found<\/h1>/);
assert.match(missing, /href="\/maps\/world\/"/);
for (const { from } of moved) assert.ok(!missing.includes(from));
assert.ok(!missing.includes("astro-island"));

console.log(
  `Checked ${pages.length} pages for metadata, structured data, static content, internal links and code separation (${Math.round(flagBytes / 1024)} kB of flag page code without a map renderer).`,
);
