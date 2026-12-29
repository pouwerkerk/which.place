// Package an additional file:// edition for play without a local server.
// Keep this separate from the web build, where terrain is fetched on demand.
import { readFile, readdir, writeFile, mkdir } from "node:fs/promises";
import { build } from "vite";
import { thirdPartyNotices } from "./notices.ts";

const result = await build({
  publicDir: false,
  build: {
    write: false,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    rolldownOptions: {
      input: "src/offline.tsx",
      output: { codeSplitting: false },
      // Icon files carry a "use client" note that means nothing here.
      onwarn(warning, warn) {
        if (warning.code !== "MODULE_LEVEL_DIRECTIVE") warn(warning);
      },
    },
  },
});
if (Array.isArray(result) || !("output" in result))
  throw new Error("Expected a single offline bundle");
const { output } = result;
const entry = output.find((file) => file.type === "chunk" && file.isEntry);
const styles = output.find((file) => file.fileName.endsWith(".css"));
if (entry?.type !== "chunk" || styles?.type !== "asset")
  throw new Error("Missing offline code or styles");
const js = entry.code;
const css = styles.source;
const files = await readdir("public/terrain", { recursive: true });
const images = [];
for (const file of files.sort()) {
  if (!file.endsWith(".webp")) continue;
  const bytes = await readFile("public/terrain/" + file);
  images.push(
    `<script type="text/plain" id="/terrain/${file.replaceAll("\\", "/")}">data:image/webp;base64,${bytes.toString("base64")}</script>`,
  );
}

const escapeText = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
const icon = await readFile("public/favicon.svg", "base64");
const license = escapeText(await readFile("LICENSE", "utf8"));
const notices = escapeText(await thirdPartyNotices(output));
await mkdir("dist", { recursive: true });
await writeFile(
  "dist/Which Place.html",
  `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0,interactive-widget=resizes-content">
<title>which.place</title>
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,${icon}">
<style>${css}</style>
</head>
<body><div id="root"></div>
<template id="which-place-license">${license}</template>
<template id="third-party-notices">${notices}</template>
${images.join("\n")}
<script type="module">${js.replaceAll("</script", "<\\/script")}</script>
</body></html>`,
);
