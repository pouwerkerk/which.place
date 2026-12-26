import type { GameRegion } from "../types";

export const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

export function indexAnswers(regions: GameRegion[]) {
  const names = new Map<string, GameRegion>();
  const prefixes = new Set<string>();
  for (const region of regions) {
    for (const alias of [region.name, ...region.aliases]) {
      const key = normalize(alias);
      if (!key) continue;
      names.set(key, region);
      for (let i = 1; i < key.length; i++) prefixes.add(key.slice(0, i));
    }
  }
  return { names, prefixes };
}
