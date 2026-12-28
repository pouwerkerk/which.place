import type { MouseEvent } from "react";
import { flagTitle, scopes, type Scope, type Style } from "./flags/modes";
import GAME_MODES, { mapName } from "./game-modes";
import { countryRoster } from "./loaders/world-countries";
import type { GameMode, MapView } from "./types";

// Every page of the site. Astro generates one HTML file per route and the
// games use the same list to follow the address bar.
export type MapRoute = { game: "maps"; mode: GameMode };
export type FlagRoute = { game: "flags"; scope: Scope };
export type Route = MapRoute | FlagRoute;

export const siteName = "Which Place";
export const mapRoutes: MapRoute[] = GAME_MODES.map((mode) => ({
  game: "maps",
  mode,
}));
// The first map is the home page until the site has one of its own.
export const home = mapRoutes[0];
const isHome = (route: Route) =>
  route.game === "maps" && route.mode === GAME_MODES[0];
export const flagRoutes: FlagRoute[] = scopes.map((scope) => ({
  game: "flags",
  scope,
}));
export const routes: Route[] = [...mapRoutes, ...flagRoutes];

export const slug = (route: Route) =>
  route.game === "flags" ? route.scope.slug : route.mode.slug;

const ownPath = (route: Route) => `/${route.game}/${slug(route)}/`;
export const pathFor = (route: Route) => (isHome(route) ? "/" : ownPath(route));

// A page's one address. The home page's game also answers to its own path,
// which redirects, so links and search engines settle on "/".
export const moved = routes
  .filter((route) => ownPath(route) !== pathFor(route))
  .map((route) => ({ from: ownPath(route), route }));

export function routeAt(pathname: string) {
  const path = pathname.replace(/\/*$/, "/");
  return (
    routes.find((route) => pathFor(route) === path) ??
    moved.find((page) => page.from === path)?.route ??
    null
  );
}

// The offline edition is a single file, so its routes live in the fragment.
export const routing = { hash: false };
export const href = (route: Route) =>
  routing.hash ? "#" + pathFor(route).slice(1, -1) : pathFor(route);

export function currentRoute(): Route {
  // Links to the flag quizzes used to be /#flags.
  if (location.hash === "#flags" && (routing.hash || location.pathname === "/"))
    return flagRoutes[0];
  const path = routing.hash ? "/" + location.hash.slice(1) : location.pathname;
  return routeAt(path) ?? home;
}

export const linkName = (route: Route) =>
  route.game === "flags" ? flagTitle(route.scope) : mapName(route.mode);

const countries = (continent?: string) =>
  countryRoster.filter(
    (c) => !c.optional && (!continent || c.continent === continent),
  ).length;

export function describe(route: Route) {
  if (isHome(route))
    return {
      heading: "Map and flag quizzes on a 3D globe",
      title: siteName + " – Map and Flag Quizzes on a 3D Globe",
      description:
        "Name all 50 US states on a 3D globe or flat map, then every country and flag. Free geography quizzes, against the clock or at your own pace.",
    };
  const page =
    route.game === "flags" ? flagPage(route.scope) : mapPage(route.mode);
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

function flagPage(scope: Scope) {
  const [flags, tagline] =
    scope.id === "US"
      ? ["all 50 US states", "Guess the State"]
      : scope.id === "CA"
        ? [
            "Canada’s 10 provinces and 3 territories",
            "Provinces and Territories",
          ]
        : scope.id === "world"
          ? [`all ${countries()} countries of the world`, "Guess the Country"]
          : [
              `all ${countries(scope.name)} countries in ${scope.name}`,
              "Guess the Country",
            ];
  return {
    heading:
      flagTitle(scope)
        .replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
        .replace(" Of ", " of ") + " Quiz",
    tagline,
    description: `Identify the flags of ${flags}. Match each name to its flag or type the answer, timed or untimed, then retry the ones you missed.`,
  };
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
export type Settings = { practice: boolean; style: Style; view?: MapView };

export function readSettings(): Settings {
  const query = new URLSearchParams(location.search);
  const view = query.get("view");
  return {
    practice: query.get("mode") === "practice",
    style: query.get("style") === "type" ? "Type" : "Match",
    view: view === "flat" || view === "globe" ? view : undefined,
  };
}

export function settingsQuery(settings: Partial<Settings>, search: string) {
  const query = new URLSearchParams(search);
  for (const key of ["mode", "style", "view"]) query.delete(key);
  if (settings.practice) query.set("mode", "practice");
  if (settings.style === "Type") query.set("style", "type");
  if (settings.view === "flat") query.set("view", "flat");
  const text = query.toString();
  return text ? "?" + text : "";
}
