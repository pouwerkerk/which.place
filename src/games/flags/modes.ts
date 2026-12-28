import GAME_MODES from "../maps/modes";

// The id is saved in run history. The slug is the public address.
export const scopes = [
  { id: "world", slug: "world", name: "World" },
  ...GAME_MODES.flatMap(({ continent, id, slug }) =>
    continent ? [{ id, slug, name: continent }] : [],
  ),
  { id: "US", slug: "us-states", name: "US states" },
  { id: "CA", slug: "canada", name: "Canada" },
];

export type Scope = (typeof scopes)[number];
export type Style = "Match" | "Type";
export const styles: Style[] = ["Match", "Type"];
export const flagTitle = (scope: Scope) => {
  if (scope.id === "world") return "World flags";
  if (scope.id === "US") return "US state flags";
  return "Flags of " + scope.name;
};
export const supportsHard = (scope: Scope, style: Style) =>
  scope.id === "US" || (scope.id === "world" && style === "Match");

export const flagModeId = (scope: Scope, style: Style, hard = false) =>
  `flags-${scope.id}-${style.toLowerCase()}${hard ? "-hard" : ""}`;

export const flagModes = scopes.flatMap((scope) =>
  styles.flatMap((style) =>
    (supportsHard(scope, style) ? [false, true] : [false]).map((hard) => ({
      id: flagModeId(scope, style, hard),
      label: `${flagTitle(scope)} · ${style}${hard ? " · Hard" : ""}`,
    })),
  ),
);
