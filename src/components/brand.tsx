import { Earth, Flag, Landmark } from "lucide-react";
import logo from "./which-place.webp?url";
import {
  capitalRoutes,
  flagRoutes,
  followInPage,
  home,
  href,
  type Route,
} from "../navigation/site";

export function Brand({
  game,
  follow,
}: {
  game: Route["game"];
  follow?: (route: Route) => void;
}) {
  const links = [
    { route: home(), name: "Maps", Icon: Earth },
    { route: flagRoutes[0], name: "Flags", Icon: Flag },
    { route: capitalRoutes[0], name: "Capitals", Icon: Landmark },
  ];
  return (
    <>
      <img
        className="brand"
        src={logo}
        alt="which.place"
        width={128}
        height={64}
        draggable={false}
      />
      <div
        className="game-link glass"
        data-on-cards={game !== "maps" || undefined}
      >
        {links
          .filter(({ route }) => route.game !== game)
          .map(({ route, name, Icon }) => (
            <a
              key={name}
              className="button"
              href={href(route)}
              title={name}
              aria-label={name}
              onClick={
                follow && ((event) => followInPage(event, () => follow(route)))
              }
            >
              <Icon size={16} />
              <span>{name}</span>
            </a>
          ))}
      </div>
    </>
  );
}
