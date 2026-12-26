import type { GameMode } from "./types";
import loadUsStates from "./loaders/us-states";
import loadWorldCountries from "./loaders/world-countries";

function continent(
  name: string,
  lat: number,
  lng: number,
  altitude: number,
  flatBounds: GameMode["flatBounds"],
): GameMode {
  return {
    id: "continent-" + name.toLowerCase().replace(" ", "-"),
    label: name + " · Countries",
    continent: name,
    initialView: { lat, lng, altitude },
    flatBounds,
    revealNoun: "countries",
    loadData: loadWorldCountries,
  };
}

const GAME_MODES: GameMode[] = [
  {
    id: "usa-states",
    flatBounds: [-125, 24, -66, 50],
    label: "USA · 50 States",
    initialView: { lat: 38, lng: -96, altitude: 2.08 },
    revealNoun: "states",
    loadData: loadUsStates,
  },
  {
    id: "world-countries",
    flatBounds: [-180, -55, 180, 76],
    label: "World · Countries",
    initialView: { lat: 10, lng: 15, altitude: 2.08 },
    revealNoun: "countries",
    loadData: loadWorldCountries,
  },
  continent("Africa", 7, 21, 1.55, [-18, -36, 52, 38]),
  continent("Asia", 29, 95, 1.65, [26, -11, 149, 56]),
  continent("Europe", 54, 15, 1.15, [-13, 35, 38, 70]),
  continent("North America", 30, -90, 1.65, [-155, 8, -54, 69]),
  continent("South America", -15, -60, 1.55, [-82, -56, -34, 13]),
  // Keep the Pacific islands together across the date line.
  continent("Oceania", -20, 153, 1.65, [110, -48, 204, 12]),
];

export default GAME_MODES;
