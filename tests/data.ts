import type { GameRegion } from "../src/types";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import modes from "../src/games/maps/modes.ts";
import { normalize } from "../src/games/shared/normalize.ts";
import { indexAnswers } from "../src/games/maps/answers.ts";
import { flatGeometry } from "../src/rendering/flat/geometry.ts";
import { regionBounds } from "../src/loaders/bounds.ts";
import { focusView } from "../src/rendering/globe/focus.ts";
import { visibleTiles, flatTiles } from "../src/rendering/globe/terrain.ts";
import {
  adjacentRemaining,
  summarizeProgress,
} from "../src/games/maps/progress.ts";
import { scoreRun, compareRun } from "../src/games/shared/run-history.ts";
import { bonusDeck, deck, choices, shuffle } from "../src/games/flags/deck.ts";
import { scopesFor, sharedScopes } from "../src/games/flags/modes.ts";
import * as site from "../src/navigation/site.ts";
import { localMap } from "../src/navigation/local-map.ts";
import {
  canPlayHard,
  hardArtwork,
  lookalikes,
} from "../src/games/flags/hard.ts";
import { playArea } from "../src/rendering/globe/play-area.ts";
import {
  attachBorders,
  markerRadiusDegrees,
} from "../src/rendering/globe/borders.ts";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { PerspectiveCamera, Scene } from "three";
import { checkTransitions } from "./state-machines.ts";
import { pages, provinceIds, zones } from "./expected-pages.ts";

async function checkData() {
  await checkTransitions();
  const canada = modes.find((mode) => mode.slug === "canada");
  assert.ok(canada);
  const provinces = await canada.loadData();
  assert.equal(provinces.length, 13);
  assert.equal(new Set(provinces.map((place) => place.id)).size, 13);
  assert.ok(
    provinces.every(
      (place) =>
        place.id.startsWith("CA-") &&
        place.optional === !provinceIds.includes(place.id),
    ),
  );
  const states = await modes[0].loadData();
  const countries = await modes[1].loadData();
  // Test real marker-only places, US state polygons and ties in the roster.
  for (const mode of modes.filter((mode) => !mode.listOnly)) {
    const places = (mode === modes[0] ? states : countries).filter(
      (r) => !r.optional && (!mode.continent || r.continent === mode.continent),
    );
    const meridian = mode === modes[1] ? 0 : mode.initialView.lng;
    const next = (r: GameRegion | null, direction: "east" | "west") =>
      adjacentRemaining(places, r, direction, meridian);
    let current = next(null, "east");
    const seen = new Set<string>();
    for (let i = 0; i < places.length; i++) {
      assert.ok(current?.center);
      assert.ok(Number.isFinite(current.center.lng));
      seen.add(current.id);
      const east = next(current, "east");
      assert.equal(next(east, "west"), current);
      current = east;
    }
    assert.equal(seen.size, places.length, mode.slug);
    assert.equal(current, next(null, "east"));
    assert.equal(next(current, "west"), next(null, "west"));
  }
  const [malta, andorra, vatican] = ["Malta", "Andorra", "Vatican City"].map(
    (name: string) => countries.find((place) => place.name === name),
  );
  assert.ok(malta && andorra && vatican);
  const trio = [malta, andorra, vatican];
  const east = (r: GameRegion | null, places = trio) =>
    adjacentRemaining(places, r, "east", 15);
  assert.equal(east(null), andorra);
  assert.equal(east(andorra), vatican);
  assert.equal(east(vatican), malta);
  assert.equal(east(malta), andorra);
  const optional = countries.find((r) => r.optional);
  assert.ok(optional);
  const { remaining } = summarizeProgress(
    [...trio, optional],
    new Set([andorra.id]),
    new Set([vatican.id]),
  );
  assert.equal(east(andorra, remaining), malta);
  assert.equal(east(malta, remaining), malta);
  assert.equal(east(malta, []), null);
  assert.deepEqual(trio, [malta, andorra, vatican]);
  const required = states.filter((r) => !r.optional);
  // Pages come from the game definitions. Saved runs refer to the ids, so
  // those must never change when an address does.
  assert.deepEqual(
    site.routes.map(site.pathFor),
    pages.map((page) => page.path),
  );
  for (const route of site.routes) {
    const path = site.pathFor(route);
    assert.equal(site.routeAt(path), route);
    assert.equal(site.routeAt(path.replace(/\/$/, "")), route);
  }
  assert.equal(new Set(site.routes.map(site.pathFor)).size, pages.length);
  // The home page is a page of its own, whichever map it opens.
  const index = site.home();
  assert.equal(site.pathFor(index), "/");
  assert.equal(site.routeAt("/"), index);
  assert.ok(!site.routes.includes(index));
  assert.equal(site.describe(index).heading, "Geography quizzes");
  assert.notEqual(
    site.describe(index).title,
    site.describe({ game: "maps", mode: index.mode }).title,
  );
  // Every time zone has a map, and only zones without a place get the world.
  const named = Object.fromEntries(
    modes.map((mode) => [mode.slug, site.linkName({ game: "maps", mode })]),
  );
  for (const [zone, name] of zones) assert.equal(named[localMap(zone)], name);
  const everywhere = Intl.supportedValuesOf("timeZone");
  assert.ok(everywhere.length > 300);
  for (const zone of everywhere) assert.ok(named[localMap(zone)], zone);
  assert.deepEqual(
    everywhere.filter(
      (zone) =>
        localMap(zone) === "world" && !/^(Antarctica|Etc)\/|^UTC$/.test(zone),
    ),
    ["Indian/Kerguelen"],
  );
  assert.equal(localMap(""), "world");
  for (const route of [index, ...site.routes]) {
    const page = site.metadata(route, "https://which.place");
    const app = page.structured["@graph"][1];
    assert.equal(page.url, "https://which.place" + site.pathFor(route));
    assert.equal(app.url, page.url);
    assert.ok("description" in app && "image" in app);
    assert.equal(app.description, page.description);
    assert.equal(app.image, page.image);
  }
  assert.equal(site.routeAt("/maps/atlantis/"), null);
  assert.equal(site.routeAt("/flags/"), null);
  assert.deepEqual(
    modes.map((mode) => mode.id),
    [
      "usa-states",
      "world-countries",
      "continent-africa",
      "continent-asia",
      "continent-europe",
      "continent-north-america",
      "continent-south-america",
      "continent-oceania",
      "canada-provinces",
    ],
  );
  const scopes = scopesFor("flags");
  assert.deepEqual(
    scopes.map((scope) => scope.id),
    [
      "world",
      "continent-africa",
      "continent-asia",
      "continent-europe",
      "continent-north-america",
      "continent-south-america",
      "continent-oceania",
      "US",
      "CA",
      "CA-provinces",
    ],
  );
  assert.equal(
    site.settingsQuery(
      { practice: true, style: "Type" },
      "?debug=true&view=flat",
    ),
    "?debug=true&mode=practice&style=type",
  );
  assert.equal(site.settingsQuery({}, "?mode=practice"), "");
  const flagDecks = scopes.map((scope) => deck(scope));
  const world = flagDecks[0];
  const byName = (list: { name: string }[]) => list.map((c) => c.name).sort();
  assert.deepEqual(byName(world), byName(countries.filter((c) => !c.optional)));
  const flagAnswers = indexAnswers(world).names;
  assert.equal(flagAnswers.get(normalize("cote d'ivoire"))?.id, "CI");
  assert.equal(flagAnswers.get(normalize("U.K."))?.id, "GB");
  assert.deepEqual(byName(flagDecks.slice(1, 7).flat()), byName(world));
  assert.deepEqual(byName(flagDecks[7]), byName(required));
  const canadaFlags = flagDecks[8];
  const provinceFlags = flagDecks[9];
  assert.deepEqual(canadaFlags.map((card) => card.id).sort(), provinceIds);
  for (const game of ["flags", "capitals"] as const) {
    const extras = bonusDeck(scopes[8], game);
    assert.deepEqual(extras.map((c) => c.id).sort(), [
      "CA-NT",
      "CA-NU",
      "CA-YT",
    ]);
    const us = bonusDeck(scopes[7], game);
    assert.deepEqual(
      us.map((c) => c.id).sort(),
      game === "flags"
        ? ["AS", "GU", "MP", "PR", "US-DC", "VI"]
        : ["AS", "GU", "MP", "PR", "VI"],
    );
    for (const item of [...extras, ...us]) {
      assert.ok(item.image && item.aspect > 0, item.id);
      assert.equal(!!item.capital, game === "capitals");
    }
    assert.deepEqual(bonusDeck(scopes[0], game), []);
  }
  assert.equal(
    bonusDeck(scopes[8], "capitals").find((c) => c.id === "CA-NU")?.name,
    "Iqaluit",
  );
  assert.deepEqual(provinceFlags.map((card) => card.id).sort(), provinceIds);
  assert.deepEqual(
    provinceFlags,
    canadaFlags.filter((card) => provinceIds.includes(card.id)),
  );
  for (const pool of flagDecks) {
    assert.deepEqual(byName(shuffle(pool)), byName(pool));
    const { names } = indexAnswers(pool);
    for (const card of pool) {
      assert.equal(names.get(normalize(card.name)), card);
      assert.ok(card.aspect > 0, card.name);
      if (card.id === "OM") {
        assert.equal(card.aspect, 7 / 4);
        assert.equal(card.image, "/src/games/flags/om.svg");
      }
      // Vite inlines the smallest flags as data URIs.
      const code = card.id.toLowerCase();
      assert.ok(
        card.image.endsWith("/" + code + ".svg") ||
          card.image.includes("data-hata='" + code + "'"),
        card.name,
      );
      const options = choices(card, pool);
      assert.equal(new Set(options.map((c) => c.id)).size, 6);
      assert.ok(options.includes(card));
      assert.ok(options.every((option) => pool.includes(option)));
    }
  }
  const territories = deck(
    site.capitalRoutes.find((r) => r.scope.slug === "us-territories")!.scope,
    "capitals",
  );
  assert.deepEqual(byName(territories), [
    "Charlotte Amalie",
    "Hagåtña",
    "Pago Pago",
    "Saipan",
    "San Juan",
  ]);
  for (const territory of territories) {
    assert.ok(territory.image && territory.aspect > 0);
    assert.equal(choices(territory, territories).length, 5);
  }
  const answers = new Map<string, string[]>();
  for (const [i, scope] of sharedScopes.entries()) {
    const pool = deck(scope, "capitals");
    assert.deepEqual(
      pool.map((c) => c.capital?.place),
      flagDecks[i].map((c) => c.name),
    );
    const names = new Set<string>();
    for (const card of pool) {
      assert.ok(card.capital);
      assert.equal(card.name, card.capital.cities[0]);
      const accepted = [card.name, ...card.aliases].map(normalize);
      assert.ok(accepted.every(Boolean));
      for (const key of new Set(accepted)) {
        assert.ok(!names.has(key), scope.name + " duplicate city " + key);
        names.add(key);
      }
      answers.set(card.id, accepted);
      const options = choices(card, pool);
      assert.equal(options.length, 6);
      assert.equal(
        options.filter((c) => accepted.includes(normalize(c.name))).length,
        1,
      );
    }
  }
  for (const [id, city] of [
    ["US", "Washington DC"],
    ["US-MN", "St Paul"],
    ["US-NY", "Albany"],
    ["CA-NL", "Saint Johns"],
    ["CA-QC", "Quebec"],
    ["BR", "Brasilia"],
    ["GQ", "Ciudad de la Paz"],
    ["ZA", "Cape Town"],
    ["ZA", "Bloemfontein"],
    ["ZA", "Pretoria"],
    ["BO", "La Paz"],
    ["LK", "Sri Jayawardenepura Kotte"],
    ["LK", "Colombo"],
    ["SZ", "Mbabane"],
  ])
    assert.ok(answers.get(id)?.includes(normalize(city)), city);
  assert.ok(!answers.get("US-NY")!.includes("ny"));
  assert.ok(!answers.get("GQ")!.includes("malabo"));
  const { lettering } = await import("../scripts/state-lettering.ts");
  assert.equal(hardArtwork({}), null);
  // California's brown letters on white should become a single opaque
  // midpoint color, including the spaces. Allow for WebP compression.
  const strip = await sharp(".cache/hard-flags/US-CA.webp")
    .extract({ left: 210, top: 570, width: 780, height: 36 })
    .removeAlpha()
    .raw()
    .toBuffer();
  const expected = [174, 163, 149];
  assert.ok(strip.every((value, i) => Math.abs(value - expected[i % 3]) <= 5));
  const statesHard = deck(scopes[7], "flags", true);
  assert.equal(statesHard.length, 50);
  assert.equal(canPlayHard(scopes[7], "Type"), true);
  assert.equal(canPlayHard(scopes[0], "Type"), false);
  assert.equal(canPlayHard(scopes[8], "Match"), false);
  for (const [i, card] of statesHard.entries()) {
    const original = flagDecks[7][i];
    const changed = lettering[card.id.slice(3)].length > 0;
    assert.equal(card.image !== original.image, changed, card.name);
    assert.equal(card.aspect, original.aspect);
    if (changed) assert.ok(card.image.endsWith(card.id + ".webp"));
  }
  assert.equal(
    site.settingsQuery({ hard: true }, "?style=type"),
    "?difficulty=hard",
  );
  assert.equal(site.settingsQuery({}, "?difficulty=hard"), "");
  for (const target of world) {
    const { family, near } = lookalikes(target.id);
    const options = choices(target, world, true);
    const ids = new Set(options.map((card) => card.id));
    assert.equal(ids.size, 6);
    assert.ok(ids.has(target.id));
    assert.equal(near.length, 10);
    for (const other of family)
      assert.ok(ids.has(other), target.id + " / " + other);
    for (const id of ids)
      assert.ok(id === target.id || near.includes(id) || family.includes(id));
  }
  for (const [a, b] of [
    ["TD", "RO"],
    ["ID", "MC"],
    ["CI", "IE"],
  ]) {
    const target = world.find((card) => card.id === a);
    assert.ok(target);
    assert.ok(choices(target, world, true).some((card) => card.id === b));
  }

  const complete = scoreRun(
    modes[0].id,
    states,
    new Set(required.map((r) => r.id)),
    new Set(),
    70000,
    false,
  );
  assert.equal(complete.bonusRevealed, 0);
  const dc = states.find((r) => r.id === "11")!;
  const assisted = scoreRun(
    modes[0].id,
    states,
    new Set(),
    new Set([required[0].id, dc.id]),
    70000,
    false,
  );
  assert.equal(assisted.revealed, 2);
  assert.equal(assisted.bonusRevealed, 1);
  for (const place of [...states, ...countries])
    assert.equal(!!place.bonusReason, place.optional, place.name);
  const last = { ...complete, id: "last", found: 49, elapsedMs: 40000 };
  const best = { ...complete, id: "best", elapsedMs: 60000 };
  assert.deepEqual(
    compareRun(complete, [
      { ...best, modeId: modes[1].id },
      { ...best, kind: "practice", elapsedMs: null },
      { ...best, total: 51 },
      last,
      { ...complete, id: "slower" },
      best,
    ]),
    { previous: last, best },
  );
  const retry = (places: GameRegion[]) =>
    scoreRun(modes[0].id, places, new Set(), new Set(), null, true);
  const pair = retry(required.slice(0, 2));
  const reversed = retry(required.slice(0, 2).reverse());
  const different = retry(required.slice(1, 3));
  assert.equal(compareRun(pair, [different, reversed]).previous, reversed);
  for (const places of [states, countries]) {
    const { names, prefixes, match } = indexAnswers(places);
    // Check back-to-back guesses wherever an accepted answer can be extended.
    for (const first of names.keys()) {
      if (!prefixes.has(first)) continue;
      for (const place of places) {
        let { prefix } = match(first);
        let field = "";
        let last = names.get(first);
        for (const letter of normalize(place.name)) {
          field += letter;
          const result = match(field, prefix);
          if (result.target) last = result.target;
          if (result.clear) field = "";
          prefix = result.prefix;
        }
        assert.equal(field, "", first + " then " + place.name);
        assert.equal(last?.id, place.id, first + " then " + place.name);
      }
    }

    assert.equal(new Set(places.map((r) => r.id)).size, places.length);
    for (const region of places) {
      assert.ok(region.id && (region.marker || region.geometry), region.name);
      for (const n of [region.name, ...region.aliases]) {
        const key = normalize(n);
        assert.equal(names.get(key)?.id, region.id, n);
        for (let i = 1; i < key.length; i++) {
          const prefix = key.slice(0, i);
          if (names.has(prefix)) assert.ok(prefixes.has(prefix), n);
        }
      }
      if (region.geometry) {
        const geometry = flatGeometry(region.geometry);
        const rings =
          geometry.type === "Polygon"
            ? geometry.coordinates
            : geometry.coordinates.flat();
        for (const ring of rings) {
          assert.ok(
            ring.every(
              ([lng], i) => i === 0 || Math.abs(lng - ring[i - 1][0]) <= 180,
            ),
            region.name,
          );
        }
        if (["Alaska", "Fiji"].includes(region.name)) {
          const { west, east } = regionBounds(region.geometry);
          assert.ok(east - west < 65, region.name);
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
  const { names, match } = indexAnswers(countries);
  const kingdom = names.get("uk");
  const ukraine = names.get("ukraine");
  assert.ok(kingdom && ukraine);
  const first = match("uk");
  assert.equal(first.target?.name, "United Kingdom");
  assert.equal(first.clear, true);
  assert.equal(match("raine", first.prefix, [kingdom]).target, ukraine);
  const repeated = match("uk", first.prefix, [kingdom]);
  assert.equal(repeated.clear, false);
  assert.equal(repeated.target, undefined);
  assert.equal(match("ukraine", repeated.prefix, [kingdom]).target, ukraine);
  // Normal duplicate feedback resumes once both places are known.
  assert.equal(match("uk", undefined, [kingdom, ukraine]).target, kingdom);
  assert.equal(
    indexAnswers([kingdom]).match("uk", undefined, [kingdom]).target,
    kingdom,
  );
  assert.equal(names.get("comoros")?.id, "174");
  assert.equal(names.get("kosovo")?.continent, "Europe");
  assert.ok(names.get("tuvalu")?.marker);
  assert.equal(names.get("drc")?.id, "180");
  assert.equal(names.get("usa")?.id, "840");

  assert.equal(playArea([]), null);
  for (const mode of modes.filter((m) => m.continent)) {
    const places = countries.filter((p) => p.continent === mode.continent);
    const area = playArea(places);
    assert.ok(area && !mode.listOnly);
    assert.equal(area.rebound(mode.initialView), null, mode.label);
    for (const place of places) {
      if (place.marker)
        assert.equal(area.distance(place.marker), 0, place.name);
    }
  }
  const us = playArea(states);
  assert.ok(us && !modes[0].listOnly);
  const home = modes[0].initialView;
  for (const [lat, lng] of [
    [38, -96],
    [61, -150],
    [21.3, -157.8],
    [18.4, -66.1],
  ]) {
    assert.equal(us.distance({ lat, lng }), 0);
    assert.equal(us.rebound({ lat, lng, altitude: 0.16 }), null);
  }
  const offshore = { lat: 38, lng: -67, altitude: 2 };
  assert.equal(us.rebound(offshore), null);
  const close = us.rebound({ ...offshore, altitude: 0.16 });
  assert.ok(close);
  assert.equal(close.altitude, 0.16);
  assert.equal(us.rebound(close), null);
  const europe = { lat: 48, lng: 12, altitude: 1.8 };
  assert.deepEqual(us.rebound(europe, home), {
    ...home,
    altitude: europe.altitude,
  });

  // The mask must follow the short arc at the date line, including on
  // the opposite side of the texture from an isolated point marker.
  const place = { id: "test", name: "Test", aliases: [], optional: false };
  const island = playArea([
    {
      ...place,
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [178, -2],
            [-178, -2],
            [-178, 2],
            [178, 2],
            [178, -2],
          ],
        ],
      },
    },
  ]);
  assert.ok(island);
  assert.equal(island.distance({ lat: 0, lng: 179 }), 0);
  assert.equal(island.distance({ lat: 0, lng: -179 }), 0);
  assert.ok(island.distance({ lat: 0, lng: 0 }) > 20);
  const dot = playArea([{ ...place, marker: { lat: 0, lng: 179.8 } }]);
  assert.ok(dot);
  assert.ok(dot.distance({ lat: 0, lng: -179.8 }) <= 1);

  // Both sides of the date line should sharpen even on subsequent wraps.
  assert.deepEqual(flatTiles(0, 0, 240, 1280, 800), []);
  for (const [scale, columns] of [
    [1000, 12],
    [3000, 24],
  ]) {
    for (const x of [-3, -1, 1, 3]) {
      const tiles = flatTiles(x * Math.PI, 0, scale, 1280, 800);
      assert.ok(tiles.some((t) => t.x === 0));
      assert.ok(tiles.some((t) => t.x === columns - 1));
      assert.ok(tiles.every((t) => t.columns === columns));
      assert.equal(new Set(tiles.map((t) => t.key)).size, tiles.length);
      assert.ok(tiles.length <= 12);
    }
  }

  for (const cols of [12, 24]) {
    for (let x = 0; x < cols; x++)
      for (let y = 0; y < cols / 2; y++) {
        const file = await readFile(`public/terrain/${cols}/${x}-${y}.webp`);
        assert.equal(file.toString("ascii", 8, 12), "WEBP");
      }
  }
  const camera = new PerspectiveCamera(50, 1.6);
  const scene = new Scene();
  const controls = new OrbitControls(camera);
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
  assert.ok(detach && borders instanceof LineSegments2);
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
  ] as const) {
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
    "Checked pages and saved ids, flag and capital decks, run comparisons, answers, borders, regional lighting and camera limits, camera framing, tile selection and all 360 terrain files.",
  );
}

await checkData();
