import type { AstroIntegration } from "astro";
import type { Rolldown } from "vite";
// An Astro island fetches its component only after the page's inline script
// runs, and the component's own imports after that. Name every file a page
// needs in its <head> so the browser fetches them together with the HTML.
import { existsSync } from "node:fs";
import { copyFile, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { thirdPartyNotices } from "./notices.ts";

// Inlined into the head. The template keeps the preview image inert until
// we know that the player actually wants a map.
function preloadView(choices: Record<"globe" | "flat", string[]>) {
  let view = new URLSearchParams(location.search).get("view");
  if (!["globe", "flat", "list"].includes(view ?? "")) {
    try {
      view = localStorage.getItem("which.place.mapView");
    } catch {
      // Storage is optional.
    }
  }
  if (view === "list") return;
  document.head.append(
    document.querySelector<HTMLTemplateElement>("#map-preview")!.content,
  );
  for (const file of choices[view === "flat" ? "flat" : "globe"]) {
    const link = document.createElement("link");
    link.rel = "modulepreload";
    link.href = "/" + file;
    document.head.append(link);
  }
}

export default function preloadGameCode(): AstroIntegration {
  // Every client chunk by file name, as the bundler reports it.
  const chunks = new Map<string, Rolldown.OutputChunk>();
  const withImports = (file: string, seen = new Set<string>()) => {
    const chunk = chunks.get(file);
    if (seen.has(file) || !chunk) return seen;
    seen.add(file);
    for (const dependency of chunk.imports) withImports(dependency, seen);
    return seen;
  };
  const chunkOf = (source: string) => {
    const found = [...chunks.values()].find((chunk) =>
      chunk.facadeModuleId?.endsWith(source),
    );
    if (!found) throw new Error("No chunk was built for " + source);
    return found.fileName;
  };
  const link = (file: string) => `<link rel="modulepreload" href="/${file}">`;

  return {
    name: "preload-game-code",
    hooks: {
      "astro:config:setup": ({ updateConfig }) => {
        updateConfig({
          vite: {
            plugins: [
              {
                name: "record-chunks",
                generateBundle(_, bundle) {
                  for (const chunk of Object.values(bundle))
                    if (chunk.type === "chunk")
                      chunks.set(chunk.fileName, chunk);
                },
              },
            ],
          },
        });
      },
      // In development there are no output chunks to enumerate yet.
      "astro:server:setup": ({ server }) => {
        server.middlewares.use((req, res, next) => {
          const file =
            req.url === "/LICENSE.txt"
              ? "LICENSE"
              : req.url === "/third-party-notices.txt"
                ? "THIRD_PARTY.md"
                : null;
          if (!file) return next();
          res.setHeader("Content-Type", "text/plain; charset=utf-8");
          readFile(file).then((bytes) => res.end(bytes), next);
        });
      },
      "astro:build:done": async ({ dir }) => {
        const root = fileURLToPath(dir);
        // Astro drops chunks that held nothing but CSS.
        for (const file of chunks.keys())
          if (!existsSync(join(root, file))) chunks.delete(file);
        await copyFile("LICENSE", join(root, "LICENSE.txt"));
        await writeFile(
          join(root, "third-party-notices.txt"),
          // Astro inlines its island runtime and Vite injects preload helpers.
          await thirdPartyNotices(chunks.values(), [
            "node_modules/astro",
            "node_modules/@astrojs/runtime",
            "node_modules/vite",
          ]),
        );
        // A map also needs one of two renderers. Which one is the player's
        // saved choice, so a script has to ask for it. Keep the key and the
        // query in step with savedView and readSettings.
        const renderers = Object.fromEntries(
          [
            ["globe", "/src/rendering/globe/earth.tsx"],
            ["flat", "/src/rendering/flat/flat-map.tsx"],
          ].map(([view, source]) => [view, [...withImports(chunkOf(source))]]),
        );
        for (const name of await readdir(root, { recursive: true })) {
          if (!name.endsWith(".html")) continue;
          const file = join(root, name);
          const html = await readFile(file, "utf8");
          const island = html.match(
            /<astro-island[^>]* component-url="\/([^"]+)"[^>]* renderer-url="\/([^"]+)"/,
          );
          if (!island) continue;
          const [, component, renderer] = island;
          const needed = withImports(renderer, withImports(component));
          let hints = [...needed].map(link).join("");
          if (html.includes('id="map-preview"')) {
            const choices = Object.fromEntries(
              Object.entries(renderers).map(([view, files]) => [
                view,
                files.filter((name) => !needed.has(name)),
              ]),
            );
            hints += `<script>(${preloadView})(${JSON.stringify(choices)})</script>`;
          }
          await writeFile(file, html.replace("</head>", hints + "</head>"));
        }
      },
    },
  };
}
