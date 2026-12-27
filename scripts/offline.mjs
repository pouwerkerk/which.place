// Package an additional file:// edition for play without a local server.
// Keep this separate from the web build, where terrain is fetched on demand.
import { readFile, readdir, writeFile, mkdir } from "node:fs/promises";
import { build } from "vite";
import { thirdPartyNotices } from "./notices.mjs";

const { output } = await build({
  publicDir: false,
  define: { __POSTHOG__: "null" },
  build: {
    write: false,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
  plugins: [
    {
      name: "offline-terrain",
      transform(source, id) {
        if (!id.endsWith("/src/main.tsx")) return;
        return (
          `
        import { DefaultLoadingManager } from "three";
        DefaultLoadingManager.setURLModifier(url =>
          document.getElementById(url)?.textContent ?? url);
      ` + source
        );
      },
    },
  ],
});
const js = output.find((file) => file.type === "chunk" && file.isEntry).code;
const css = output.find((file) => file.fileName.endsWith(".css")).source;
const files = await readdir("public/terrain", { recursive: true });
const images = [];
for (const file of files.sort()) {
  if (!file.endsWith(".webp")) continue;
  const bytes = await readFile("public/terrain/" + file);
  images.push(
    `<script type="text/plain" id="/terrain/${file.replaceAll("\\", "/")}">data:image/webp;base64,${bytes.toString("base64")}</script>`,
  );
}

const notices = (await thirdPartyNotices())
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;");
await mkdir("dist", { recursive: true });
await writeFile(
  "dist/Which Place.html",
  `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0,interactive-widget=resizes-content">
<title>which.place</title>
<style>${css}</style>
</head>
<body><div id="root"></div>
<template id="third-party-notices">${notices}</template>
${images.join("\n")}
<script type="module">${js.replaceAll("</script", "<\\/script")}</script>
</body></html>`,
);
