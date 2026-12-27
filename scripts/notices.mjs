import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const noticeFile = /^(licen[cs]e|notice|copyrightnotice)(\.(txt|md))?$/i;

// Use the installed, locked packages so nested versions keep their own notices.
// Tailwind is a build dependency whose CSS also ships in the game.
export async function thirdPartyNotices() {
  const { packages } = JSON.parse(await readFile("package-lock.json", "utf8"));
  const sections = [(await readFile("THIRD_PARTY.md", "utf8")).trim()];
  for (const [dir, pkg] of Object.entries(packages)) {
    if (!dir || (pkg.dev && dir !== "node_modules/tailwindcss")) continue;
    const name = dir.split("node_modules/").at(-1);
    // The lockfile includes optional binaries for other operating systems.
    let entries;
    try {
      entries = await readdir(dir);
    } catch (error) {
      if (pkg.optional && error.code === "ENOENT") continue;
      throw error;
    }
    const files = entries.filter((file) => noticeFile.test(file)).sort();
    // Lerc ships the copyright statement in its README. Include the full
    // Apache 2.0 terms from another installed Apache-licensed package.
    if (name === "lerc" && !files.length) {
      const readme = await readFile(join(dir, "README.md"), "utf8");
      const credit = readme.split("## Licensing")[1]?.trim();
      if (!credit) throw new Error("Review the lerc license in README.md");
      sections.push(`## ${name} ${pkg.version}\n\n${credit}`);
      sections.push(await readFile("node_modules/web-worker/LICENSE", "utf8"));
      continue;
    }
    if (!files.some((file) => /^licen[sc]e/i.test(file))) {
      throw new Error(`Missing license for ${dir}`);
    }
    sections.push(`## ${name} ${pkg.version}`);
    for (const file of files) {
      sections.push((await readFile(join(dir, file), "utf8")).trim());
    }
  }
  return sections.join("\n\n").replaceAll("\r\n", "\n") + "\n";
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await writeFile("dist/third-party-notices.txt", await thirdPartyNotices());
}
