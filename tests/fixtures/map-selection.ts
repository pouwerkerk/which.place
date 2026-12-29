// Drive the real selection hook with imports the browser test can settle in
// any order. No test-only exports or fake loaders in the shipped game.
import { createElement, StrictMode, useLayoutEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { useMapSelection } from "../../src/games/maps/use-map-selection";

import type { GameMode, GameRegion } from "../../src/types";
import type { Route } from "../../src/navigation/site";

export type Sample = Pick<GameRegion, "name" | "continent">;
const requests: PromiseWithResolvers<Sample[]>[] = [];
const pushes: string[] = [];
let resets = 0;
async function loadAtlas(): Promise<GameRegion[]> {
  const request = Promise.withResolvers<Sample[]>();
  requests.push(request);
  const places = await request.promise;
  return places.map((place) => ({
    ...place,
    id: place.name,
    aliases: [],
    optional: false,
  }));
}
function mode(label: string, continent?: string): GameMode {
  return {
    id: label,
    slug: label.toLowerCase(),
    label,
    continent,
    listOnly: true,
    revealNoun: "countries",
    loadData: continent ? loadAtlas : () => loadAtlas(),
  };
}
const states = mode("States");
const africa = mode("Africa", "Africa");
const europe = mode("Europe", "Europe");
const canada = mode("Canada");

interface Fixture {
  map: ReturnType<typeof useMapSelection>;
  arrive: (mode: GameMode) => void;
  states: GameMode;
  africa: GameMode;
  europe: GameMode;
  canada: GameMode;
  requests: typeof requests;
  results: () => [string, boolean, number, string[]];
}

declare global {
  interface Window {
    selection: Fixture;
  }
}

function navigate(route: Route) {
  if (route.game !== "maps") throw new Error("Expected a map route");
  pushes.push(route.mode.label);
  window.selection.arrive(route.mode);
}

function Game() {
  const [mode, arrive] = useState(states);
  const map = useMapSelection(
    { route: { game: "maps", mode }, navigate },
    false,
    () => resets++,
  );
  useLayoutEffect(() => {
    window.selection = {
      map,
      arrive,
      africa,
      europe,
      canada,
      states,
      requests,
      results: () => [map.mode.label, map.practice, resets, pushes],
    };
  });
  return null;
}

createRoot(document.body.appendChild(document.createElement("div"))).render(
  createElement(StrictMode, null, createElement(Game)),
);
