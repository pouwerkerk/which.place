type Quiz = [slug: string, name: string, total: number];

// The public pages, written out independently of the game definitions so a
// renamed slug or a missing page fails the tests.
// Each entry is [slug, name shown in the picker, places to name].
export const maps: Quiz[] = [
  ["us-states", "US States", 50],
  ["world", "World", 194],
  ["africa", "Africa", 54],
  ["asia", "Asia", 46],
  ["europe", "Europe", 45],
  ["north-america", "North America", 23],
  ["south-america", "South America", 12],
  ["oceania", "Oceania", 14],
  ["canada", "Canada", 13],
];
export const flags: Quiz[] = [
  ["world", "World flags", 194],
  ["africa", "Flags of Africa", 54],
  ["asia", "Flags of Asia", 46],
  ["europe", "Flags of Europe", 45],
  ["north-america", "Flags of North America", 23],
  ["south-america", "Flags of South America", 12],
  ["oceania", "Flags of Oceania", 14],
  ["us-states", "US state flags", 50],
  ["canada", "Flags of Canada", 13],
  ["canada-provinces", "Canadian provincial flags", 10],
];
export const capitals: Quiz[] = [
  ["world", "World capitals", 194],
  ["africa", "Capitals of Africa", 54],
  ["asia", "Capitals of Asia", 46],
  ["europe", "Capitals of Europe", 45],
  ["north-america", "Capitals of North America", 23],
  ["south-america", "Capitals of South America", 12],
  ["oceania", "Capitals of Oceania", 14],
  ["us-states", "US state capitals", 50],
  ["canada", "Capitals of Canada", 13],
  ["us-territories", "US territory capitals", 5],
];

export const provinceIds = [
  "CA-AB",
  "CA-BC",
  "CA-MB",
  "CA-NB",
  "CA-NL",
  "CA-NS",
  "CA-ON",
  "CA-PE",
  "CA-QC",
  "CA-SK",
];

// The home page opens one of the maps, chosen in the browser. The tests visit
// from this time zone, where a first visit gets the US States map.
export const zone = "America/Chicago";
export const home = { path: "/", game: "maps", name: "US States", total: 50 };
// What a first visit from elsewhere gets.
export const zones: [string, string][] = [
  ["America/New_York", "US States"],
  ["Pacific/Honolulu", "US States"],
  ["America/Toronto", "North America"],
  ["America/Mexico_City", "North America"],
  ["America/Sao_Paulo", "South America"],
  ["America/Argentina/Buenos_Aires", "South America"],
  ["Europe/Amsterdam", "Europe"],
  ["Atlantic/Reykjavik", "Europe"],
  ["Africa/Lagos", "Africa"],
  ["Indian/Mauritius", "Africa"],
  ["Asia/Tokyo", "Asia"],
  ["Asia/Kolkata", "Asia"],
  ["Australia/Sydney", "Oceania"],
  ["Pacific/Auckland", "Oceania"],
  ["UTC", "World"],
  ["Antarctica/Troll", "World"],
];
// The quizzes, each at its own address.
export const pages = [
  ...maps.map(([slug, name, total]) => ({
    path: `/maps/${slug}/`,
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
  ...capitals.map(([slug, name, total]) => ({
    path: `/capitals/${slug}/`,
    game: "capitals",
    name,
    total,
  })),
];
export const site = "https://which.place";
