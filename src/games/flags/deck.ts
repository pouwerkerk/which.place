/// <reference types="vite/client" />
import { canadianTerritories } from "../maps/modes";
import { countryRoster } from "../../loaders/world-countries";
import type { Place } from "../../types";
import { lookalikes, masked } from "./hard";
import type { CardGame, Scope } from "./modes";
import oman from "./om.svg?url";

declare const __FLAG_ASPECTS__: Record<string, number>;
declare const __SUBDIVISIONS__: { id: string; name: string; capital: string }[];
const images = import.meta.glob<string>(
  [
    "/node_modules/@johnmorrisdotca/hata/dist/svg/{??,us-??,ca-??}.svg",
    "!/node_modules/@johnmorrisdotca/hata/dist/svg/om.svg",
  ],
  { eager: true, query: "?url", import: "default" },
);

export type Card = Place & {
  image: string;
  aspect: number;
  // For capitals, name is the answer and the place is the prompt.
  capital?: { place: string; cities: string[] };
};

// The five inhabited territories included as bonuses on the US map.
const usTerritories = new Set(["AS", "GU", "MP", "PR", "VI"]);

const cityAliases: Record<string, string[]> = {
  AG: ["St. John’s"],
  "CA-NL": ["Saint John’s"],
  "CA-QC": ["Québec", "Ville de Québec"],
  CZ: ["Praha"],
  GD: ["Saint George’s"],
  GU: ["Agaña"],
  KI: ["Tarawa"],
  LK: ["Sri Jayewardenepura Kotte", "Sri Jayawardanapura Kotte", "Kotte"],
  LU: ["Luxembourg City"],
  MM: ["Nay Pyi Taw"],
  MN: ["Ulan Bator"],
  NR: ["Yaren District"],
  SM: ["San Marino"],
  UA: ["Kiev"],
  US: ["Washington", "DC"],
  "US-MN": ["St. Paul"],
};

function card(
  id: string,
  place: string,
  aliases: string[],
  cities?: string[],
): Card {
  const image =
    id === "OM"
      ? oman
      : images[
          `/node_modules/@johnmorrisdotca/hata/dist/svg/${id.toLowerCase()}.svg`
        ];
  return {
    id,
    name: cities ? cities[0] : place,
    aliases: cities
      ? [...cities.slice(1), ...(cityAliases[id] ?? [])]
      : aliases,
    capital: cities ? { place, cities } : undefined,
    image,
    aspect: __FLAG_ASPECTS__[id],
    optional: false,
  };
}

export function deck(
  scope: Scope,
  game: CardGame = "flags",
  hard = false,
): Card[] {
  const capitals = game === "capitals";
  if (scope.subdivision) {
    const { country } = scope.subdivision;
    return __SUBDIVISIONS__
      .filter(
        ({ id }) =>
          id.startsWith(country + "-") && !canadianTerritories.has(id),
      )
      .map(({ id, name, capital }) => {
        const flag = card(
          id,
          name,
          [id.slice(3)],
          capitals ? [capital] : undefined,
        );
        if (hard) flag.image = masked?.get(id) ?? flag.image;
        return flag;
      });
  }
  return countryRoster
    .filter((c) =>
      scope.id === "US-territories"
        ? usTerritories.has(c.cca2)
        : !c.optional && (scope.id === "world" || scope.name === c.continent),
    )
    .map((c) =>
      card(c.cca2, c.name, c.aliases, capitals ? c.capital : undefined),
    );
}

// Bonus cards stay out of the regular question and distractor pools.
export function bonusDeck(scope: Scope, game: CardGame): Card[] {
  if (scope.id === "CA")
    return __SUBDIVISIONS__
      .filter(({ id }) => canadianTerritories.has(id))
      .map(({ id, name, capital }) =>
        card(
          id,
          name,
          [id.slice(3)],
          game === "capitals" ? [capital] : undefined,
        ),
      );
  if (scope.id !== "US") return [];
  const territories = countryRoster
    .filter((c) => usTerritories.has(c.cca2))
    .map((c) =>
      card(
        c.cca2,
        c.name,
        c.aliases,
        game === "capitals" ? c.capital : undefined,
      ),
    );
  // The federal district has a flag, but no separate capital.
  if (game === "flags")
    territories.push(
      card("US-DC", "District of Columbia", ["DC", "Washington DC"]),
    );
  return territories;
}

export function shuffle<T>(items: T[]) {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// Draw distractors from the full region, even when practicing one missed question.
export function choices(target: Card, pool: Card[], hard = false) {
  const others = shuffle(pool.filter((c) => c.id !== target.id));
  if (hard && !target.id.startsWith("US-")) {
    const { family, near } = lookalikes(target.id);
    const rank = (id: string) =>
      family.includes(id) ? 0 : near.includes(id) ? 1 : 2;
    // The stable sort keeps each tier random, including on a retry.
    others.sort((a, b) => rank(a.id) - rank(b.id));
  }
  return shuffle([target, ...others.slice(0, 5)]);
}
