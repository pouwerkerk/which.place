import GAME_MODES from "../game-modes";

export const scopes = [
  { id: "world", name: "World" },
  ...GAME_MODES.flatMap(({ continent, id }) =>
    continent ? [{ id, name: continent }] : [],
  ),
  { id: "US", name: "US states" },
  { id: "CA", name: "Canada" },
];

export type Scope = (typeof scopes)[number];
export type Style = "Match" | "Type";
export const styles: Style[] = ["Match", "Type"];
export const flagTitle = (scope: Scope) => {
  if (scope.id === "world") return "World flags";
  if (scope.id === "US") return "US state flags";
  return "Flags of " + scope.name;
};
export const flagModeId = (scope: Scope, style: Style) =>
  `flags-${scope.id}-${style.toLowerCase()}`;

export const flagModes = scopes.flatMap((scope) =>
  styles.map((style) => ({
    id: flagModeId(scope, style),
    label: `${flagTitle(scope)} · ${style}`,
  })),
);
