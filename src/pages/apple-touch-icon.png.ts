import type { APIRoute } from "astro";
import sharp from "sharp";

export const GET: APIRoute = async () => {
  // iOS applies its own mask, so fill the transparent corners of the tab icon.
  const png = await sharp("public/favicon.svg", { density: 288 })
    .resize(180, 180)
    .flatten({ background: "#090909" })
    .png()
    .toBuffer();
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png" },
  });
};
