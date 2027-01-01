import { Fragment, useRef, useState } from "react";
import { Earth, Flag, ChevronDown, Check } from "lucide-react";
import QuizPicker from "../../components/quiz-picker";
import {
  capitalRoutes,
  flagRoutes,
  followInPage,
  href,
} from "../../navigation/site";
import { deck } from "./deck";
import { quizTitle } from "./modes";
import type { Settings, RoundProps } from "./use-flag-set";

function options(routes: typeof flagRoutes) {
  return routes.map((route) => ({
    route,
    scope: route.scope,
    size: deck(route.scope, route.game).length,
  }));
}
function sections(routes: typeof flagRoutes) {
  const items = options(routes);
  return [
    {
      heading: "",
      rows: items.filter(
        ({ scope }) => scope.id === "world" || scope.id.startsWith("US"),
      ),
    },
    {
      heading: "Canada",
      rows: items.filter(({ scope }) => scope.subdivision?.country === "CA"),
    },
    {
      heading: "Continents",
      rows: items.filter(({ scope }) => scope.id.startsWith("continent-")),
    },
  ];
}
const sets = { flags: sections(flagRoutes), capitals: sections(capitalRoutes) };

export default function FlagPicker({
  round,
  finished,
  change,
}: {
  round: RoundProps["round"];
  finished: boolean;
  change: (settings: Settings) => void;
}) {
  const { game, scope, style, practice, retry } = round;
  const capitals = game === "capitals";
  const label = capitals ? "Choose capital set" : "Choose flag set";
  const picker = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(practice);
  return (
    <>
      <button
        className="mode-switch glass"
        aria-label={label}
        aria-description={
          (scope.id === "CA"
            ? "Canada, provinces and territories"
            : scope.name) + (practice ? ", practice" : ", timed")
        }
        aria-haspopup="dialog"
        onClick={() => {
          setDraft(practice);
          picker.current?.showModal();
        }}
      >
        <Earth className="map-icon" size={18} />
        <strong>
          {scope.id === "CA-provinces"
            ? "Canada · Provinces"
            : quizTitle(game, scope)}
        </strong>
        {practice && <span>{retry ? "Retry" : "Practice"}</span>}
        <ChevronDown size={16} />
      </button>
      <dialog
        className="picker"
        ref={picker}
        aria-label={label}
        onClick={(e) => {
          if (e.target === picker.current) picker.current.close();
        }}
      >
        <QuizPicker
          heading={capitals ? "Choose a capital quiz" : "Choose a flag quiz"}
          practice={draft}
          setPractice={setDraft}
        >
          {sets[game].map(({ heading, rows }) => (
            <Fragment key={heading}>
              {heading && <h3>{heading}</h3>}
              {rows.map(({ route, scope: item, size }) => (
                <a
                  key={item.id}
                  className="button"
                  href={href(route, draft)}
                  aria-current={item === scope ? "page" : undefined}
                  onClick={(event) =>
                    followInPage(event, () => {
                      picker.current?.close();
                      if (
                        item !== scope ||
                        draft !== practice ||
                        retry ||
                        finished
                      )
                        change({
                          game,
                          scope: item,
                          style,
                          practice: draft,
                          hard: round.hard,
                        });
                    })
                  }
                >
                  {item.subdivision || item.id === "US-territories" ? (
                    <Flag size={18} />
                  ) : (
                    <Earth size={18} />
                  )}
                  {item.subdivision?.country === "CA" ? (
                    <span>
                      <span className="sr-only">Canada · </span>
                      {item.id === "CA"
                        ? "Provinces & territories"
                        : "Provinces only"}
                    </span>
                  ) : (
                    item.name
                  )}
                  <small>
                    {item === scope && <Check size={16} />}
                    {size}
                  </small>
                </a>
              ))}
              {heading === "Canada" && !capitals && (
                <p>
                  For Canada’s national flag, choose North America or World.
                </p>
              )}
            </Fragment>
          ))}
        </QuizPicker>
      </dialog>
    </>
  );
}
