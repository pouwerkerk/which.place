import type { GameRegion } from "../../types";
import { normalize } from "../shared/normalize";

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

  function match(
    key: string,
    previous: Continuation = fresh,
    collected: readonly GameRegion[] = [],
  ) {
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

    // Score UK immediately. Once it's known, keep the next "Uk" in
    // the field if it can still become an unanswered place like Ukraine.
    if (prefixes.has(candidate) && collected.includes(target)) {
      for (const [name, place] of names) {
        if (name.startsWith(candidate) && !collected.includes(place))
          return { prefix: previous, clear: false };
      }
    }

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
