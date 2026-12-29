import type { Rolldown } from "vite";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

const noticeFile = /^(licen[cs]e|notice|copyrightnotice)(\.(txt|md))?$/i;

// The game data, fonts and generated styles can be inlined without leaving
// a JavaScript module in the final chunks. Include their packages explicitly.
export async function thirdPartyNotices(
  chunks: Iterable<Rolldown.OutputChunk | Rolldown.OutputAsset>,
  extra: string[] = [],
) {
  const dirs = new Set([
    ...extra,
    "node_modules/@fontsource-variable/fraunces",
    "node_modules/@fontsource-variable/manrope",
    "node_modules/@johnmorrisdotca/hata",
    "node_modules/tailwindcss",
    "node_modules/us-atlas",
    "node_modules/world-atlas",
    "node_modules/world-countries",
  ]);
  // Include each nested version actually bundled, excluding build tools and
  // platform-specific binaries that only run on the build machine.
  for (const chunk of chunks) {
    if (chunk.type !== "chunk") continue;
    for (const id of chunk.moduleIds) {
      const dir = id
        .replaceAll("\\", "/")
        .match(/node_modules\/(?:.*\/node_modules\/)?(?:@[^/]+\/)?[^/]+/)?.[0];
      if (dir) dirs.add(dir);
    }
  }

  const sections = [(await readFile("THIRD_PARTY.md", "utf8")).trim()];
  for (const dir of [...dirs].sort()) {
    const { name, version } = JSON.parse(
      await readFile(join(dir, "package.json"), "utf8"),
    );
    const files = (await readdir(dir)).filter((f) => noticeFile.test(f)).sort();
    if (!files.some((file) => /^licen[sc]e/i.test(file))) {
      throw new Error(`Missing license for ${dir}`);
    }
    sections.push(`## ${name} ${version}`);
    for (const file of files) {
      sections.push((await readFile(join(dir, file), "utf8")).trim());
    }
  }
  return sections.join("\n\n").replaceAll("\r\n", "\n") + "\n";
}
