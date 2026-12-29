// Optional local review after a Hata update. The game and CI never run OCR.
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { flagName } from "@johnmorrisdotca/hata/names";
import { obscure, raster } from "./hard-flags.ts";
import { lettering } from "./state-lettering.ts";

function words(input: Buffer) {
  const tsv = execFileSync(
    "tesseract",
    ["stdin", "stdout", "-l", "eng", "--psm", "11", "tsv"],
    { input, encoding: "utf8" },
  );
  return tsv
    .split("\n")
    .flatMap((line) => {
      const fields = line.split("\t");
      const word = fields[11];
      return Number(fields[10]) >= 60 && /^[a-z0-9]{3,}$/i.test(word)
        ? [word]
        : [];
    })
    .join(" · ");
}

const rows = [];
for (const [code, strokes] of Object.entries(lettering)) {
  const id = "US-" + code;
  const source = await raster(id, 1600);
  const normal = await source.png().toBuffer();
  const hard = strokes.length ? await obscure(id, strokes) : null;
  const preview = (buffer: Buffer) =>
    `<img alt="${flagName(id)}" src="data:image/webp;base64,${buffer.toString("base64")}">`;
  const original = preview(
    await source.resize(800).webp({ quality: 95 }).toBuffer(),
  );
  rows.push(`<section><h2>${flagName(id)}</h2>
    <figure>${original}<figcaption>Normal</figcaption><small>${words(normal)}</small></figure>
    <figure>${hard ? preview(hard) : original}<figcaption>Hard</figcaption><small>${hard ? words(hard) : "Original artwork"}</small></figure></section>`);
}
await mkdir(".cache", { recursive: true });
await writeFile(
  ".cache/flag-review.html",
  `<!doctype html>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>US state flags · Which Place</title>
<style>
body{margin:48px auto;padding:0 4%;max-width:900px;background:#091a2e;color:#f4f7fa;font:16px/1.5 system-ui}
h1,h2{font-family:Georgia,serif}h2{grid-column:span 2;margin:0}
section{display:grid;grid-template-columns:repeat(2, minmax(0,1fr));gap:16px 4%;padding:24px 0;border-top:1px solid #284257}
figure{margin:0}img{width:100%;border-radius:4px}figcaption{font-weight:bold;color:#91f5d5}small,p{color:#bcd0df}
</style>
<h1>US state flags</h1>
<p>Compare the original flags with Hard mode. Text under each image shows possible OCR matches.
Check ribbons and seals by eye, even where OCR found nothing.</p>
${rows.join("\n")}`,
);
console.log("Open .cache/flag-review.html to compare the flags.");
