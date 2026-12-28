import type { GameRegion } from "../types";
import { regionBounds } from "./bounds";
import STATE_ALIASES from "./state-aliases";
import { regionsFromTopology } from "./topology";

const bonuses = new Set(["11", "60", "66", "69", "72", "78"]);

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
      aliases: STATE_ALIASES[name] ?? [],
    };
  });
}
