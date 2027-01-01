import GAME_MODES from "../maps/modes";

// The id is saved in run history. The slug is the public address.
export type Scope = {
  id: string;
  slug: string;
  name: string;
  subdivision?: { country: "US" | "CA"; noun: string; exclude?: string[] };
};

export const sharedScopes: Scope[] = [
  { id: "world", slug: "world", name: "World" },
  ...GAME_MODES.flatMap(({ continent, id, slug }) =>
    continent ? [{ id, slug, name: continent }] : [],
  ),
  {
    id: "US",
    slug: "us-states",
    name: "US states",
    subdivision: { country: "US", noun: "state" },
  },
  {
    id: "CA",
    slug: "canada",
    name: "Canada",
    subdivision: { country: "CA", noun: "province or territory" },
  },
];

export type Style = "Match" | "Type";
export const styles: Style[] = ["Match", "Type"];
export type CardGame = "flags" | "capitals";
const flagScopes: Scope[] = [
  ...sharedScopes,
  {
    id: "CA-provinces",
    slug: "canada-provinces",
    name: "Canada · Provinces only",
    subdivision: {
      country: "CA",
      noun: "province",
      exclude: ["CA-NT", "CA-NU", "CA-YT"],
    },
  },
];
const capitalScopes: Scope[] = [
  ...sharedScopes,
  { id: "US-territories", slug: "us-territories", name: "US territories" },
];
export const scopesFor = (game: CardGame) =>
  game === "capitals" ? capitalScopes : flagScopes;

export const quizTitle = (game: CardGame, scope: Scope) => {
  if (game === "capitals") {
    if (scope.id === "world") return "World capitals";
    if (scope.id === "US") return "US state capitals";
    if (scope.id === "US-territories") return "US territory capitals";
    return "Capitals of " + scope.name;
  }
  if (scope.id === "world") return "World flags";
  if (scope.id === "US") return "US state flags";
  if (scope.id === "CA-provinces") return "Canadian provincial flags";
  return "Flags of " + scope.name;
};
export const supportsHard = (scope: Scope, style: Style) =>
  scope.id === "US" || (scope.id === "world" && style === "Match");

export const cardModeId = (
  game: CardGame,
  scope: Scope,
  style: Style,
  hard = false,
) => `${game}-${scope.id}-${style.toLowerCase()}${hard ? "-hard" : ""}`;

export const cardModes = (["flags", "capitals"] as const).flatMap((game) =>
  scopesFor(game).flatMap((scope) =>
    styles.flatMap((style) =>
      (game === "flags" && supportsHard(scope, style)
        ? [false, true]
        : [false]
      ).map((hard) => ({
        id: cardModeId(game, scope, style, hard),
        label: `${quizTitle(game, scope)} · ${style}${hard ? " · Hard" : ""}`,
      })),
    ),
  ),
);
