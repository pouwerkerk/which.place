import type { MouseEvent } from "react";
import {
  quizTitle,
  type CardGame,
  scopesFor,
  type Scope,
  type Style,
} from "../games/flags/modes";
import GAME_MODES, { mapName } from "../games/maps/modes";
import { countryRoster } from "../loaders/world-countries";
import { localMap } from "./local-map";
import type { GameMode, QuizView } from "../types";
import { readRuns } from "../games/shared/run-history";

// Every page of the site. Astro generates one HTML file per route and the
// games use the same list to follow the address bar.
export type MapRoute = { game: "maps"; mode: GameMode; home?: true };
export type CardRoute = { game: CardGame; scope: Scope };
export type Route = MapRoute | CardRoute;

export const siteName = "Which Place";
export const mapRoutes: MapRoute[] = GAME_MODES.map((mode) => ({
  game: "maps",
  mode,
}));
const cardRoutes = (game: CardGame): CardRoute[] =>
  scopesFor(game).map((scope) => ({ game, scope }));
export const flagRoutes = cardRoutes("flags");
export const capitalRoutes = cardRoutes("capitals");
// The quizzes. The home page is one more page, at "/".
export const routes: Route[] = [...mapRoutes, ...flagRoutes, ...capitalRoutes];

// The home page opens one of the maps: the one this browser played last or,
// before that, the one for its time zone. Its HTML is the same for everyone,
// so it describes the site, and the choice is made once per visit.
let chosen: MapRoute | undefined;
export const home = (): MapRoute =>
  (chosen ??= { game: "maps", mode: localMode(), home: true });

function localMode() {
  if (typeof window === "undefined") return GAME_MODES[0];
  const played = readRuns()
    ?.map((run) => GAME_MODES.find((mode) => mode.id === run.modeId))
    .find(Boolean);
  const local = localMap(
    Intl.DateTimeFormat().resolvedOptions().timeZone ?? "",
  );
  return played ?? GAME_MODES.find((mode) => mode.slug === local)!;
}
const isHome = (route: Route) => route.game === "maps" && !!route.home;

export const slug = (route: Route) =>
  route.game !== "maps" ? route.scope.slug : route.mode.slug;

export const pathFor = (route: Route) =>
  isHome(route) ? "/" : `/${route.game}/${slug(route)}/`;

export function routeAt(pathname: string) {
  const path = pathname.replace(/\/*$/, "/");
  return path === "/"
    ? home()
    : (routes.find((route) => pathFor(route) === path) ?? null);
}

// The offline edition is a single file, so its routes live in the fragment.
export const routing = { hash: false };
export const href = (route: Route, practice = false) =>
  (routing.hash ? "#" + pathFor(route).slice(1, -1) : pathFor(route)) +
  (practice ? "?mode=practice" : "");

export function cardRouteFor(game: CardGame, mode: GameMode) {
  const options = game === "flags" ? flagRoutes : capitalRoutes;
  return options.find(route => route.scope.slug === mode.slug)!;
}

export function currentRoute(): Route {
  // Links to the flag quizzes used to be /#flags.
  if (location.hash === "#flags" && (routing.hash || location.pathname === "/"))
    return flagRoutes[0];
  const path = routing.hash ? "/" + location.hash.slice(1).split("?")[0] : location.pathname;
  return routeAt(path) ?? home();
}

export const linkName = (route: Route) =>
  route.game === "maps"
    ? mapName(route.mode)
    : quizTitle(route.game, route.scope);

const countries = (continent?: string) =>
  countryRoster.filter(
    (c) => !c.optional && (!continent || c.continent === continent),
  ).length;

export function describe(route: Route) {
  if (isHome(route))
    return {
      heading: "Geography quizzes",
      title: siteName + " – Geography Quizzes with Maps, Flags and Capitals",
      description:
        "Name places on a globe, map or list. Test your knowledge of flags and capitals around the world, across the US and in Canada.",
    };
  const page = route.game === "maps" ? mapPage(route.mode) : cardPage(route);
  return { ...page, title: `${page.heading} – ${page.tagline} | ${siteName}` };
}

// Everything a page's head says about it. Astro writes this into the HTML and
// the games rewrite it when the player moves to another page.
export function metadata(route: Route, site: string | URL) {
  const page = describe(route);
  const url = new URL(pathFor(route), site).href;
  const image = new URL(`/social/${route.game}.jpg`, site).href;
  const website = {
    "@type": "WebSite",
    "@id": new URL("/#website", site).href,
    name: siteName,
    url: new URL("/", site).href,
  };
  return {
    ...page,
    url,
    image,
    structured: {
      "@context": "https://schema.org",
      "@graph": [
        website,
        {
          "@type": "WebApplication",
          name: isHome(route) ? siteName : page.heading,
          url,
          description: page.description,
          image,
          applicationCategory: "GameApplication",
          genre: "Geography quiz",
          operatingSystem: "Any",
          browserRequirements: "Requires JavaScript",
          inLanguage: "en",
          isAccessibleForFree: true,
          offers: { "@type": "Offer", price: 0, priceCurrency: "USD" },
          isPartOf: { "@id": website["@id"] },
        },
      ],
    },
  };
}

function mapPage(mode: GameMode) {
  if (mode.listOnly)
    return {
      heading: "Canada Quiz",
      tagline: "Name the Provinces and Territories",
      description:
        "Name all 13 provinces and territories of Canada from memory. Fill the alphabetical list against the clock or practice with hints.",
    };
  const states = mode.revealNoun === "states";
  const places = states
    ? "all 50 US states"
    : mode.continent
      ? `all ${countries(mode.continent)} countries in ${mode.continent}`
      : `all ${countries()} countries of the world`;
  return {
    heading: mapName(mode) + " Map Quiz",
    tagline: states ? "Name All 50 States" : "Name Every Country",
    description: `Name ${places} on a 3D globe or flat map. Race the clock or practice with hints, then review the ${mode.revealNoun} you missed.`,
  };
}

function cardPage({ game, scope }: CardRoute) {
  const heading = quizTitle(game, scope)
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
    .replace(" Of ", " of ") + " Quiz";
  if (scope.id === "US-territories")
    return {
      heading,
      tagline: "Name the Capital",
      description: "Name the capitals of 5 US territories, from Puerto Rico to Guam. Match each territory to a city or type your answer from memory.",
    };
  const [places, tagline] = cardRegion(scope);
  if (game === "capitals") {
    const region =
      scope.id === "CA" ? "all 13 Canadian provinces and territories" : places;
    return {
      heading,
      tagline: "Name the Capital",
      description: `Name the capitals of ${region}. Pick from six cities or type your answer, then practice the ones you missed.`,
    };
  }
  return {
    heading,
    tagline,
    description: `Identify the flags of ${places}. Match each name to its flag or type the answer, timed or untimed, then retry the ones you missed.`,
  };
}

function cardRegion(scope: Scope): [places: string, tagline: string] {
  switch (scope.id) {
    case "US":
      return ["all 50 US states", "Guess the State"];
    case "CA":
      return [
        "Canada’s 10 provinces and 3 territories",
        "Provinces and Territories",
      ];
    case "CA-provinces":
      return ["all 10 Canadian provinces", "Guess the Province"];
    case "world":
      return [`all ${countries()} countries of the world`, "Guess the Country"];
    default:
      return [
        `all ${countries(scope.name)} countries in ${scope.name}`,
        "Guess the Country",
      ];
  }
}

// A plain click follows the link inside the page. Leave new tabs to the browser.
export function followInPage(
  event: MouseEvent<HTMLAnchorElement>,
  follow: () => void,
) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  follow();
}

// Round settings that a shared link can carry in its query string.
export type Settings = {
  practice: boolean;
  style: Style;
  hard?: boolean;
  view?: QuizView;
};

export function readSettings(): Settings {
  const query = new URLSearchParams(routing.hash ? location.hash.split("?")[1] : location.search);
  const view = query.get("view");
  return {
    hard: query.get("difficulty") === "hard",
    practice: query.get("mode") === "practice",
    style: query.get("style") === "type" ? "Type" : "Match",
    view: view === "flat" || view === "globe" || view === "list" ? view : undefined,
  };
}

export function settingsQuery(settings: Partial<Settings>, search: string) {
  const query = new URLSearchParams(search);
  for (const key of ["mode", "style", "view", "difficulty"]) query.delete(key);
  if (settings.practice) query.set("mode", "practice");
  if (settings.style === "Type") query.set("style", "type");
  if (settings.hard) query.set("difficulty", "hard");
  if (settings.view && settings.view !== "globe") query.set("view", settings.view);
  const text = query.toString();
  return text ? "?" + text : "";
}
