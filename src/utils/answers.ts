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

  function match(key: string, previous: string) {
    const extended = previous + key;
    const prior = names.get(previous);
    // A completed alias may also start the next answer. After US + A,
    // keep the A available for Australia, even when we reach "US" again.
    const continuing =
      previous !== "" &&
      (names.has(extended) || (!prior && prefixes.has(extended)));
    const candidate = continuing ? extended : key;
    const target = names.get(candidate);
    if (!target)
      return { prefix: prefixes.has(extended) ? previous : "", clear: false };

    let prefix = "";
    if (prefixes.has(candidate)) prefix = candidate;
    else if (prefixes.has(key)) prefix = key;

    // Finishing "Vatican City" after "Vatican" is still one answer.
    const samePlace = continuing && target === prior;
    return { prefix, target: samePlace ? undefined : target, clear: true };
  }

  return { names, prefixes, match };
}
