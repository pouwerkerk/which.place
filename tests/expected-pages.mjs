// The public pages, written out independently of the game definitions so a
// renamed slug or a missing page fails the tests.
// Each entry is [slug, name shown in the picker, places to name].
export const maps = [
  ["us-states", "US States", 50],
  ["world", "World", 194],
  ["africa", "Africa", 54],
  ["asia", "Asia", 46],
  ["europe", "Europe", 45],
  ["north-america", "North America", 23],
  ["south-america", "South America", 12],
  ["oceania", "Oceania", 14],
];
export const flags = [
  ["world", "World flags", 194],
  ["africa", "Flags of Africa", 54],
  ["asia", "Flags of Asia", 46],
  ["europe", "Flags of Europe", 45],
  ["north-america", "Flags of North America", 23],
  ["south-america", "Flags of South America", 12],
  ["oceania", "Flags of Oceania", 14],
  ["us-states", "US state flags", 50],
  ["canada", "Flags of Canada", 13],
];
// The US States map is the home page. Its own address redirects there.
export const moved = [{ from: "/maps/us-states/", to: "/" }];
export const pages = [
  ...maps.map(([slug, name, total]) => ({
    path: slug === "us-states" ? "/" : `/maps/${slug}/`,
    game: "maps",
    name,
    total,
  })),
  ...flags.map(([slug, name, total]) => ({
    path: `/flags/${slug}/`,
    game: "flags",
    name,
    total,
  })),
];
export const site = "https://which.place";
