import GAME_MODES, { mapName } from "./modes";
import {
  cardRouteFor,
  type Route,
  followInPage,
  href,
  mapRoutes,
} from "../../navigation/site";
import type { GameMode } from "../../types";

// World, Europe, US States, Asia: a few maps to offer beside the one open.
const examples = [1, 4, 0, 3].map((i) => GAME_MODES[i]);

// The home page is also the site's index. Until a round starts it says what
// the site is and offers a few of the other quizzes.
export default function Welcome({
  heading,
  mode,
  practice,
  gone,
  chooseMap,
  follow,
}: {
  heading: string;
  mode: GameMode;
  practice: boolean;
  gone: boolean;
  chooseMap: (mode: GameMode) => void;
  follow: (route: Route) => void;
}) {
  const flags = cardRouteFor("flags", mode);
  const capitals = cardRouteFor("capitals", mode);
  return (
    <aside className="welcome glass" data-gone={gone || undefined}>
      <strong>{heading}</strong>
      <p>Start with the {mapName(mode)} map, or try another quiz.</p>
      <nav aria-label="Other quizzes">
        {examples
          .filter((item) => item !== mode)
          .slice(0, 3)
          .map((item) => (
            <a
              key={item.id}
              href={href(mapRoutes[GAME_MODES.indexOf(item)])}
              onClick={(event) => followInPage(event, () => chooseMap(item))}
            >
              {mapName(item)}
            </a>
          ))}
        <a
          href={href(flags, practice)}
          onClick={(event) => followInPage(event, () => follow(flags))}
        >
          Flags
        </a>
        <a
          href={href(capitals, practice)}
          onClick={(event) => followInPage(event, () => follow(capitals))}
        >
          Capitals
        </a>
      </nav>
    </aside>
  );
}
