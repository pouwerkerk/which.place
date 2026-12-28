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
import SiteFooter from "../components/site-footer";
import {
  currentRoute,
  describe,
  href,
  metadata,
  pathFor,
  routing,
  settingsQuery,
  type FlagRoute,
  type MapRoute,
  type Route,
  type Settings,
} from "./site";
import { capturePageView } from "../analytics/analytics";
import { useRunHistory } from "../games/shared/use-run-history";
import "../index.css";
import "../App.css";

export type GameProps = {
  // Back or Forward asked for this page. A game with a round in progress
  // confirms before it calls settle.
  pending: Route | null;
  settle: (accept: boolean) => void;
  navigate: (route: Route) => void;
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
  const fragment = href(route);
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

// During a history request the browser has already changed the URL.
// During a link request it has not. Only the former may need a rollback.
type Navigation =
  | { status: "settled" | "restoring" }
  | { status: "link" | "history"; destination: Route };

export default function Shell({
  maps: Maps,
  flags: Flags,
}: {
  maps: Game<MapRoute>;
  flags: Game<FlagRoute>;
}) {
  const [route, setRoute] = useState(currentRoute);
  const [navigation, setNavigation] = useState<Navigation>({
    status: "settled",
  });
  const pending = "destination" in navigation ? navigation.destination : null;
  const history = useRunHistory();
  const here = useRef(0);

  // The page's static introduction makes way for the game.
  useLayoutEffect(() => document.getElementById("intro")?.remove(), []);

  useEffect(() => {
    // Give an old /#flags link its new address.
    here.current = position() ?? 0;
    const url =
      address(route) === location.pathname + location.search + location.hash
        ? null
        : address(route);
    if (url || position() === null)
      window.history.replaceState({ index: here.current }, "", url);
  }, []);

  useEffect(() => {
    const sync = () => {
      const destination = currentRoute();
      // Forward can undo Back while the confirmation is still on screen.
      if (href(destination) === href(route)) {
        here.current = position() ?? here.current;
        setNavigation({ status: "settled" });
      } else setNavigation({ status: "history", destination });
    };
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [route]);

  // Before the game's own effects, so a page view precedes its game_ready.
  useLayoutEffect(() => {
    describePage(route);
    capturePageView(pathFor(route), route.game === "flags" ? "flags" : "map");
  }, [route]);

  const navigate = useCallback(
    (next: Route) => {
      // Round settings belong to one game. Keep ?debug and the like.
      const search =
        next.game === route.game
          ? location.search
          : settingsQuery({}, location.search);
      if (href(next) !== href(currentRoute()))
        window.history.pushState(
          { index: ++here.current },
          "",
          address(next, search),
        );
      setNavigation({ status: "settled" });
      setRoute(next);
    },
    [route],
  );
  const settle = useCallback(
    (accept: boolean) => {
      if (!pending) return;
      if (navigation.status === "link") {
        if (accept) navigate(pending);
        else setNavigation({ status: "settled" });
        return;
      }
      const arrived = position();
      if (accept) {
        here.current = arrived ?? here.current;
        // An old #flags link gets its new address here too.
        window.history.replaceState(
          { index: here.current },
          "",
          address(pending),
        );
        setRoute(pending);
      } else if (arrived !== null && arrived !== here.current) {
        // Step back to the entry the player was on. Its address, settings and
        // the entries after it are as they were.
        setNavigation({ status: "restoring" });
        window.history.go(here.current - arrived);
        return;
      } else {
        // An entry this page did not make, such as a fragment typed by hand.
        window.history.pushState({ index: ++here.current }, "", address(route));
      }
      setNavigation({ status: "settled" });
    },
    [navigation.status, pending, route, navigate],
  );
  // A link outside the game. The game confirms first, as for Back.
  const follow = useCallback(
    (next: Route) => {
      if (href(next) !== href(route))
        setNavigation({ status: "link", destination: next });
    },
    [route],
  );
  const share = useCallback(
    (settings: Partial<Settings>) => {
      if (routing.hash || navigation.status !== "settled") return;
      const search = settingsQuery(settings, location.search);
      if (search !== location.search)
        window.history.replaceState(
          window.history.state,
          "",
          location.pathname + search + location.hash,
        );
    },
    [navigation.status],
  );

  const props = { pending, settle, navigate, share, history, debug };
  return (
    <StrictMode>
      <h1 className="sr-only">{describe(route).heading}</h1>
      <Suspense fallback={<main className="app" aria-busy="true" />}>
        {route.game === "flags" ? (
          <Flags route={route} {...props} />
        ) : (
          <Maps route={route} {...props} />
        )}
      </Suspense>
      <SiteFooter route={route} follow={follow} />
    </StrictMode>
  );
}
