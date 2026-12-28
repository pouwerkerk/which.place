import type { APIRoute } from "astro";
import { home, pathFor, routes } from "../navigation/site";

export const GET: APIRoute = ({ site }) =>
  new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[home(), ...routes].map((route) => `  <url><loc>${new URL(pathFor(route), site)}</loc></url>`).join("\n")}
</urlset>
`,
    { headers: { "Content-Type": "application/xml" } },
  );
