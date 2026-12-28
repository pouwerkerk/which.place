import type { GameRegion } from "../../types";

export const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

// After a match the field clears, but a later keystroke can still belong
// to that spelling ("Niger" + "ia") or reuse its suffix ("US" + "Australia").
export type Continuation =
  | { kind: "fresh" }
  | { kind: "extend"; key: string; place: GameRegion }
  | { kind: "overlap"; key: string };
export const fresh: Continuation = { kind: "fresh" };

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

  function match(key: string, previous: Continuation = fresh) {
    const extended = previous.kind === "fresh" ? key : previous.key + key;
    const continuing =
      previous.kind !== "fresh" &&
      (names.has(extended) ||
        (previous.kind === "overlap" && prefixes.has(extended)));
    const candidate = continuing ? extended : key;
    const target = names.get(candidate);
    if (!target)
      return {
        prefix: prefixes.has(extended) ? previous : fresh,
        clear: false,
      };

    let prefix: Continuation = fresh;
    if (prefixes.has(candidate))
      prefix = { kind: "extend", key: candidate, place: target };
    else if (prefixes.has(key)) prefix = { kind: "overlap", key };

    // Finishing "Vatican City" after "Vatican" is still one answer.
    const samePlace =
      continuing && previous.kind === "extend" && target === previous.place;
    return { prefix, target: samePlace ? undefined : target, clear: true };
  }

  return { names, prefixes, match };
}
