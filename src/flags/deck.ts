/// <reference types="vite/client" />
import { countryRoster } from "../loaders/world-countries";
import type { GameRegion } from "../types";
import type { Scope } from "./modes";

declare const __FLAG_ASPECTS__: Record<string, number>;
declare const __SUBDIVISIONS__: { id: string; name: string }[];
const images = import.meta.glob<string>(
  "/node_modules/@johnmorrisdotca/hata/dist/svg/{??,us-??,ca-??}.svg",
  { eager: true, query: "?url", import: "default" },
);

export type Card = GameRegion & { image: string; aspect: number };

function card(id: string, name: string, aliases: string[]): Card {
  const image =
    images[
      `/node_modules/@johnmorrisdotca/hata/dist/svg/${id.toLowerCase()}.svg`
    ];
  return {
    id,
    name,
    aliases,
    image,
    aspect: __FLAG_ASPECTS__[id],
    optional: false,
  };
}

export function deck(scope: Scope): Card[] {
  if (scope.id === "US" || scope.id === "CA") {
    return __SUBDIVISIONS__
      .filter(({ id }) => id.startsWith(scope.id + "-"))
      .map(({ id, name }) => card(id, name, [id.slice(3)]));
  }
  return countryRoster
    .filter(
      (c) =>
        !c.optional && (scope.id === "world" || scope.name === c.continent),
    )
    .map((c) => card(c.cca2, c.name, c.aliases));
}

export function shuffle<T>(items: T[]) {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// Draw distractors from the full region, even when practicing one missed flag.
export function choices(target: Card, pool: Card[]) {
  const others = shuffle(pool.filter((c) => c.id !== target.id));
  return shuffle([target, ...others.slice(0, 5)]);
}
