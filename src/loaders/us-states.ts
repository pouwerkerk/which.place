import type { GameRegion } from "../types";
import { regionBounds } from "./bounds";
import STATE_ALIASES from "./state-aliases";
import { regionsFromTopology } from "./topology";

const territory = "This is a US territory, not a state.";
const bonuses = new Map([
  ["11", "The District of Columbia is a federal district, not a state."],
  ["60", territory],
  ["66", territory],
  ["69", territory],
  ["72", territory],
  ["78", territory],
]);

export default async function loadUsStates(): Promise<GameRegion[]> {
  const { default: atlas } = await import("us-atlas/states-10m.json");
  return regionsFromTopology(atlas, "states").map((feature) => {
    const id = String(feature.id);
    const name = String(feature.properties?.name);
    return {
      id,
      name,
      geometry: feature.geometry,
      center: regionBounds(feature.geometry).center,
      optional: bonuses.has(id),
      bonusReason: bonuses.get(id),
      aliases: STATE_ALIASES[name] ?? [],
    };
  });
}
