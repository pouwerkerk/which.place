import { mkdir, readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";
import { lettering, type Stroke } from "./state-lettering.ts";

// Use explicit pixel sizes. Some of the source SVG viewBoxes are 36,000
// units across, and rendering at the intrinsic size would exhaust memory.
export async function raster(code: string, width: number) {
  const svg = await readFile(
    code === "OM"
      ? "src/games/flags/om.svg"
      : `node_modules/@johnmorrisdotca/hata/dist/svg/${code.toLowerCase()}.svg`,
    "utf8",
  );
  const [, , w, h] = svg
    .match(/viewBox="([^"]+)"/)![1]
    .split(/\s+/)
    .map(Number);
  const height = Math.round((width * h) / w);
  return sharp(
    Buffer.from(
      svg.replace("<svg ", `<svg width="${width}" height="${height}" `),
    ),
  );
}

// Use a single opaque midpoint color for each line, including curved seals.
// A translucent overlay would leave the original letters readable.
export function midpoint(background: number, ink: number) {
  const channels = [16, 8, 0].map((shift) =>
    Math.round((((background >> shift) & 255) + ((ink >> shift) & 255)) / 2),
  );
  return `rgb(${channels.join(",")})`;
}

export async function obscure(code: string, strokes: Stroke[]) {
  const image = await raster(code, 1200);
  const { width, height } = await image.metadata();
  const paths = strokes.map(
    ([size, path, background, ink]) =>
      `<path d="${path}" stroke="${midpoint(background, ink)}" stroke-width="${size}"/>`,
  );
  const mask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 400 ${height / 3}" fill="none" stroke-linejoin="round">${paths.join("")}</svg>`,
  );
  return image
    .composite([{ input: mask }])
    .webp({ quality: 92 })
    .toBuffer();
}

// A small color grid retains stripe order, unlike a single average color.
// Only the nearest codes travel to the browser.
async function neighbors(codes: string[]) {
  const grids = new Map<string, Buffer>();
  for (const code of codes) {
    const flag = await raster(code, 96);
    grids.set(
      code,
      await flag.resize(8, 6, { fit: "fill" }).removeAlpha().raw().toBuffer(),
    );
  }
  return Object.fromEntries(
    codes.map((code) => {
      const target = grids.get(code)!;
      const distances = codes
        .filter((other) => other !== code)
        .map((other) => ({
          other,
          distance: grids
            .get(other)!
            .reduce((sum, value, i) => sum + Math.abs(value - target[i]), 0),
        }));
      distances.sort((a, b) => a.distance - b.distance);
      return [code, distances.slice(0, 10).map((item) => item.other)];
    }),
  );
}

// Shared by Astro, the offline Vite build and the data tests. The web
// build emits separate assets and the offline build inlines the same files.
export async function prepareHardFlags(countries: string[], states: string[]) {
  const directory = ".cache/hard-flags";
  await mkdir(directory, { recursive: true });
  const masked = [];
  for (const id of states) {
    const strokes = lettering[id.slice(3)];
    if (!strokes) throw new Error(`Review lettering for ${id}`);
    if (!strokes.length) continue;
    const output = await obscure(id, strokes);
    await writeFile(`${directory}/${id}.webp`, output);
    masked.push(id);
  }
  return {
    __MASKED_STATES__: JSON.stringify(masked),
    __FLAG_NEIGHBORS__: JSON.stringify(await neighbors(countries)),
  };
}
