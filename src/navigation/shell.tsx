import {
  lazy,
  StrictMode,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
} from "react";
import {
  canSyncSettings,
  transitionNavigation,
  type Navigation,
  type NavigationEvent,
} from "./navigation";
import SiteFooter from "../components/site-footer";
import {
  currentRoute,
  describe,
  href,
  metadata,
  pathFor,
  routing,
  readSettings,
  settingsQuery,
  type CardRoute,
  type MapRoute,
  type Route,
  type Settings,
} from "./site";
import { capturePageView } from "../analytics/analytics";
import { useRunHistory } from "../games/shared/use-run-history";
import "../index.css";
import "../App.css";

export type GameProps = {
  // A link, Back or Forward requested this page. A game in progress
  // confirms before it calls settle.
  pending: Route | null;
  settle: (accept: boolean) => void;
  navigate: (route: Route) => void;
  follow: (route: Route) => void;
  share: (settings: Partial<Settings>) => void;
  history: ReturnType<typeof useRunHistory>;
  debug: boolean;
};
type Game<R> = ComponentType<GameProps & { route: R }>;

const debug = new URLSearchParams(location.search).get("debug") === "true";
export const lazyMaps = lazy(() => import("../games/maps/map-game"));
export const lazyFlags = lazy(() => import("../games/flags/flag-game"));

function address(route: Route, search = location.search) {
  if (!routing.hash) return pathFor(route) + search;
  const fragment = href(route, readSettings().practice);
  return (
    location.pathname + location.search + (fragment === "#" ? "" : fragment)
  );
}

// Each history entry records its position, so a refused Back or Forward can
// return to the entry it left.
function position(): number | null {
  const index: unknown = window.history.state?.index;
  return typeof index === "number" ? index : null;
}

// Keep the head in step with the page the player moved to. The offline
// edition has only a title.
function describePage(route: Route) {
  document.title = describe(route).title;
  const canonical = document.querySelector<HTMLLinkElement>(
    'link[rel="canonical"]',
  );
  if (!canonical) return;
  const page = metadata(route, canonical.href);
  canonical.href = page.url;
  const values: Record<string, string> = {
    description: page.description,
    "og:title": page.title,
    "og:description": page.description,
    "og:url": page.url,
    "og:image": page.image,
    "twitter:title": page.title,
    "twitter:description": page.description,
    "twitter:image": page.image,
  };
  for (const [name, content] of Object.entries(values))
    document
      .querySelector(`meta[name="${name}"], meta[property="${name}"]`)
      ?.setAttribute("content", content);
  const structured = document.querySelector(
    'script[type="application/ld+json"]',
  );
  if (structured) structured.textContent = JSON.stringify(page.structured);
}

export default function Shell({
  maps: Maps,
  flags: Flags,
}: {
  maps: Game<MapRoute>;
  flags: Game<CardRoute>;
}) {
  const [navigation, setNavigation] = useState<Navigation>(() => ({
    status: "settled",
    route: currentRoute(),
    index: position() ?? 0,
  }));
  const { route } = navigation;
  const pending = "destination" in navigation ? navigation.destination : null;
  const history = useRunHistory();

  // Browser events can arrive between renders. Advance the snapshot and
  // apply each history operation once, outside React's render cycle.
  const latest = useRef(navigation);
  const send = useCallback((event: NavigationEvent) => {
    const previous = latest.current;
    const { state, effect } = transitionNavigation(previous, event);
    latest.current = state;
    setNavigation(state);
    const { route, index } = state;
    switch (effect?.type) {
      case "push": {
        // Only the clock setting is shared across games.
        const search =
          route.game === previous.route.game
            ? location.search
            : settingsQuery({ practice: readSettings().practice }, location.search);
        window.history.pushState({ index }, "", address(route, search));
        break;
      }
      case "replace":
        window.history.replaceState({ index }, "", address(route));
        break;
      case "go":
        window.history.go(effect.delta);
        break;
    }
  }, []);

  // The page's static introduction makes way for the game.
  useLayoutEffect(() => document.getElementById("intro")?.remove(), []);

  useEffect(() => {
    // Give an old /#flags link its new address.
    const { route, index } = latest.current;
    const url = address(route);
    if (
      position() === null ||
      url !== location.pathname + location.search + location.hash
    )
      window.history.replaceState({ index }, "", url);

    const sync = () =>
      send({
        type: "traverse",
        destination: currentRoute(),
        index: position(),
      });
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [send]);

  // Before the game's own effects, so a page view precedes its game_ready.
  useLayoutEffect(() => {
    describePage(route);
    capturePageView(pathFor(route), route.game === "maps" ? "map" : route.game);
  }, [route]);

  const navigate = useCallback(
    (destination: Route) => send({ type: "navigate", destination }),
    [send],
  );
  const settle = useCallback(
    (accept: boolean) => send({ type: "settle", accept }),
    [send],
  );
  const follow = useCallback(
    (destination: Route) => send({ type: "link", destination }),
    [send],
  );
  const syncSettings = canSyncSettings(navigation, routing.hash);
  const share = useCallback(
    (settings: Partial<Settings>) => {
      if (routing.hash && navigation.status === "settled") {
        const fragment = href(route, settings.practice);
        if (fragment !== (location.hash || "#"))
          window.history.replaceState(window.history.state, "", fragment);
        return;
      }
      if (!syncSettings) return;
      const search = settingsQuery(settings, location.search);
      if (search !== location.search)
        window.history.replaceState(
          window.history.state,
          "",
          location.pathname + search + location.hash,
        );
    },
    [syncSettings, navigation.status, route],
  );

  const props = { pending, settle, navigate, follow, share, history, debug };
  return (
    <StrictMode>
      <h1 className="sr-only">{describe(route).heading}</h1>
      <Suspense fallback={<main className="app" aria-busy="true" />}>
        {route.game !== "maps" ? (
          <Flags key={route.game} route={route} {...props} />
        ) : (
          <Maps route={route} {...props} />
        )}
      </Suspense>
      <SiteFooter route={route} follow={follow} />
    </StrictMode>
  );
}
