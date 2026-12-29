import { createServer } from "vite";

// Run the checks inside Vite so static imports see the same data, assets
// and build-time constants as the game.
const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true },
});
try {
  await server.ssrLoadModule("/tests/data.ts");
} finally {
  await server.close();
}
