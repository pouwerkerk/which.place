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
import SiteFooter from "./components/site-footer";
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
import { capturePageView } from "./utils/analytics";
import { useRunHistory } from "./utils/use-run-history";
import "./index.css";
import "./App.css";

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
export const lazyMaps = lazy(() => import("./map-game"));
export const lazyFlags = lazy(() => import("./flags/flags"));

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

export default function Shell({
  maps: Maps,
  flags: Flags,
}: {
  maps: Game<MapRoute>;
  flags: Game<FlagRoute>;
}) {
  const [route, setRoute] = useState(currentRoute);
  const [asked, setAsked] = useState<Route | null>(null);
  const pending = asked && href(asked) !== href(route) ? asked : null;
  const history = useRunHistory();
  // The entry the game is on, and whether the browser is returning to it.
  const here = useRef(0);
  const returning = useRef(false);
  // Whether a link asked for the pending page, rather than Back or Forward.
  const linked = useRef(false);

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
    const sync = () => {
      if (returning.current) returning.current = false;
      else {
        linked.current = false;
        setAsked(currentRoute());
      }
    };
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      setAsked(null);
      setRoute(next);
    },
    [route],
  );
  const settle = useCallback(
    (accept: boolean) => {
      if (!pending) return;
      if (linked.current) {
        linked.current = false;
        if (accept) navigate(pending);
        else setAsked(null);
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
        returning.current = true;
        window.history.go(here.current - arrived);
      } else {
        // An entry this page did not make, such as a fragment typed by hand.
        window.history.pushState({ index: ++here.current }, "", address(route));
      }
      setAsked(null);
    },
    [pending, route, navigate],
  );
  // A link outside the game. The game confirms first, as for Back.
  const follow = useCallback((next: Route) => {
    linked.current = true;
    setAsked(next);
  }, []);
  const share = useCallback((settings: Partial<Settings>) => {
    if (routing.hash || returning.current) return;
    const search = settingsQuery(settings, location.search);
    if (search !== location.search)
      window.history.replaceState(
        window.history.state,
        "",
        location.pathname + search + location.hash,
      );
  }, []);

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
