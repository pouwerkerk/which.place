import { useEffect, useRef, useState } from "react";
import { Earth, Flag, Landmark } from "lucide-react";
import logo from "./which-place.webp?url";
import ScrollFade from "./scroll-fade";
import {
  followInPage,
  href,
  linkName,
  routes,
  slug,
  type Route,
} from "../navigation/site";

const games = [
  { game: "maps", name: "Maps", Icon: Earth },
  { game: "flags", name: "Flags", Icon: Flag },
  { game: "capitals", name: "Capitals", Icon: Landmark },
] as const;
type Game = Route["game"];

export function Brand({
  region,
  game,
  practice = false,
  follow,
}: {
  region: string;
  game: Game;
  practice?: boolean;
  follow?: (route: Route) => void;
}) {
  const [choosing, setChoosing] = useState<Game>();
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
        role="group"
        aria-label="Game"
        className="game-link glass"
        data-on-cards={game !== "maps" || undefined}
      >
        {games.map(({ game: next, name, Icon }) => {
          const route = routes.find(
            (r) => r.game === next && slug(r) === region,
          );
          const label = (
            <>
              <Icon size={16} />
              <span>{name}</span>
            </>
          );
          const props = {
            className: "button",
            title: name,
            "aria-label": name,
          };
          if (!route && follow)
            return (
              <button
                key={next}
                {...props}
                aria-haspopup="dialog"
                onClick={() => setChoosing(next)}
              >
                {label}
              </button>
            );
          return (
            <a
              key={next}
              {...props}
              aria-current={next === game ? "true" : undefined}
              href={route ? href(route, practice) : "#quizzes"}
              onClick={
                follow && route
                  ? (event) =>
                      followInPage(event, () => {
                        if (next !== game) follow(route);
                      })
                  : undefined
              }
            >
              {label}
            </a>
          );
        })}
      </div>
      {choosing && follow && (
        <ChooseRegion
          game={choosing}
          canada={region === "canada-provinces"}
          practice={practice}
          follow={follow}
          close={() => setChoosing(undefined)}
        />
      )}
    </>
  );
}

// A scope unique to one game needs an explicit choice before the usual
// leave-round confirmation. Opening this dialog never navigates.
function ChooseRegion({
  game,
  canada,
  practice,
  follow,
  close,
}: {
  game: Game;
  canada: boolean;
  practice: boolean;
  follow: (route: Route) => void;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const options = routes.filter(
    (r) => r.game === game && (!canada || slug(r) === "canada"),
  );
  return (
    <dialog
      className="picker"
      aria-labelledby="region-title"
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="panel">
        <h2 id="region-title">
          {canada
            ? "Include the territories?"
            : game === "maps"
              ? "Choose a map quiz"
              : "Choose a flag quiz"}
        </h2>
        <p>
          {canada
            ? "This quiz covers all 10 provinces and 3 territories."
            : "US territories are only available in Capitals. Choose another region to continue."}
        </p>
        <ScrollFade className="maps">
          {options.map((route) => (
            <a
              className="button"
              key={slug(route)}
              href={href(route, practice)}
              onClick={(event) =>
                followInPage(event, () => {
                  close();
                  follow(route);
                })
              }
            >
              {canada && game === "maps" ? "Canada · List" : linkName(route)}
            </a>
          ))}
        </ScrollFade>
        <button className="secondary" onClick={close}>
          Cancel
        </button>
      </div>
    </dialog>
  );
}
