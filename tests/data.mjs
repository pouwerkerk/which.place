import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "vite";
import { EventDispatcher, PerspectiveCamera, Scene } from "three";

const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true },
});
try {
  const { default: modes } = await server.ssrLoadModule("/src/game-modes.ts");
  const { normalize, indexAnswers } = await server.ssrLoadModule(
    "/src/utils/answers.ts",
  );
  const { focusView } = await server.ssrLoadModule("/src/globe/focus.ts");
  const { visibleTiles } = await server.ssrLoadModule("/src/globe/terrain.ts");
  const states = await modes[0].loadData();
  const countries = await modes[1].loadData();
  for (const places of [states, countries]) {
    const { names, prefixes } = indexAnswers(places);
    assert.equal(new Set(places.map((r) => r.id)).size, places.length);
    for (const region of places) {
      assert.ok(region.id && (region.marker || region.geometry), region.name);
      for (const n of [region.name, ...region.aliases]) {
        const key = normalize(n);
        assert.equal(names.get(key).id, region.id, n);
        for (let i = 1; i < key.length; i++) {
          const prefix = key.slice(0, i);
          if (names.has(prefix)) assert.ok(prefixes.has(prefix), n);
        }
      }
      const view = focusView(region, 50, 1.5);
      assert.ok(Object.values(view).every(Number.isFinite), region.name);
      if (["Alaska", "Fiji"].includes(region.name))
        assert.ok(Math.abs(view.lng) > 145);
    }
  }
  assert.equal(states.filter((r) => !r.optional).length, 50);
  assert.equal(countries.filter((r) => !r.optional).length, 194);
  for (const country of countries.filter((r) => !r.optional)) {
    assert.equal(
      modes.filter((m) => m.continent === country.continent).length,
      1,
      country.name,
    );
  }
  const { names } = indexAnswers(countries);
  assert.equal(names.get("comoros").id, "174");
  assert.equal(names.get("kosovo").continent, "Europe");
  assert.ok(names.get("tuvalu").marker);
  assert.equal(names.get("drc").id, "180");
  assert.equal(names.get("usa").id, "840");

  for (const cols of [12, 24]) {
    for (let x = 0; x < cols; x++)
      for (let y = 0; y < cols / 2; y++) {
        const file = await readFile(`public/terrain/${cols}/${x}-${y}.webp`);
        assert.equal(file.toString("ascii", 8, 12), "WEBP");
      }
  }
  const camera = new PerspectiveCamera(50, 1.6);
  const { attachBorders, markerRadiusDegrees } = await server.ssrLoadModule(
    "/src/globe/borders.ts",
  );
  const scene = new Scene();
  const controls = new EventDispatcher();
  camera.position.z = 308;
  const detach = attachBorders(
    {
      camera: () => camera,
      scene: () => scene,
      controls: () => controls,
      getGlobeRadius: () => 100,
    },
    countries,
  );
  assert.equal(scene.children.length, 1);
  const [borders] = scene.children;
  const overviewWidth = borders.material.linewidth;
  assert.ok(overviewWidth > 1);
  assert.equal(markerRadiusDegrees(camera, 100, 800), 0.34);
  camera.position.z = 116;
  controls.dispatchEvent({ type: "change" });
  const closeWidth = borders.material.linewidth;
  assert.ok(closeWidth > overviewWidth);
  assert.ok(
    markerRadiusDegrees(camera, 100, 800) <
      markerRadiusDegrees(camera, 100, 400),
  );
  detach();
  assert.equal(scene.children.length, 0);
  camera.position.z = 308;
  controls.dispatchEvent({ type: "change" });
  assert.equal(borders.material.linewidth, closeWidth);
  for (const [z, columns] of [
    [300, null],
    [180, 12],
    [130, 24],
    [-130, 24],
  ]) {
    camera.position.set(0, 0, z);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const tiles = visibleTiles(camera, 100);
    if (columns === null) assert.equal(tiles.length, 0);
    else {
      assert.ok(tiles.length > 0 && tiles.length <= 12);
      assert.ok(tiles.every((t) => t.columns === columns));
      if (z < 0)
        assert.ok(
          tiles.some((t) => t.x === 0) &&
            tiles.some((t) => t.x === columns - 1),
        );
    }
  }
  console.log(
    "Checked answers, borders, camera framing, tile selection and all 360 terrain files.",
  );
} finally {
  await server.close();
}
