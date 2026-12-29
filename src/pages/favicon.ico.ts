import type { APIRoute } from "astro";
import sharp from "sharp";

export const GET: APIRoute = async () => {
  const sizes = [16, 32, 48];
  const svg = sharp("public/favicon.svg");
  const images = await Promise.all(
    sizes.map((size) => svg.clone().resize(size, size).png().toBuffer()),
  );

  // ICO stores a six-byte header and one 16-byte directory entry per image.
  const directory = Buffer.alloc(6 + images.length * 16);
  directory.writeUInt16LE(1, 2); // icon
  directory.writeUInt16LE(images.length, 4);
  let offset = directory.length;
  for (const [i, image] of images.entries()) {
    const entry = 6 + i * 16;
    directory[entry] = directory[entry + 1] = sizes[i];
    directory.writeUInt16LE(1, entry + 4); // planes
    directory.writeUInt16LE(32, entry + 6); // bits per pixel
    directory.writeUInt32LE(image.length, entry + 8);
    directory.writeUInt32LE(offset, entry + 12);
    offset += image.length;
  }
  return new Response(new Uint8Array(Buffer.concat([directory, ...images])), {
    headers: { "Content-Type": "image/x-icon" },
  });
};
