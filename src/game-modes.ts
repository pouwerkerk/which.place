import type { GameMode } from "./types";
import loadUsStates from "./loaders/us-states";
import loadWorldCountries from "./loaders/world-countries";

function continent(
  name: string,
  lat: number,
  lng: number,
  altitude: number,
): GameMode {
  return {
    id: "continent-" + name.toLowerCase().replace(" ", "-"),
    label: name + " · Countries",
    continent: name,
    initialView: { lat, lng, altitude },
    revealNoun: "countries",
    loadData: loadWorldCountries,
  };
}

const GAME_MODES: GameMode[] = [
  {
    id: "usa-states",
    label: "USA · 50 States",
    initialView: { lat: 38, lng: -96, altitude: 2.08 },
    revealNoun: "states",
    loadData: loadUsStates,
  },
  {
    id: "world-countries",
    label: "World · Countries",
    initialView: { lat: 10, lng: 15, altitude: 2.08 },
    revealNoun: "countries",
    loadData: loadWorldCountries,
  },
  continent("Africa", 7, 21, 1.55),
  continent("Asia", 29, 95, 1.65),
  continent("Europe", 54, 15, 1.15),
  continent("North America", 30, -90, 1.65),
  continent("South America", -15, -60, 1.55),
  continent("Oceania", -20, 153, 1.65),
];

export default GAME_MODES;
