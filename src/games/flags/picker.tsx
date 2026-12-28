import { useRef, useState } from "react";
import { Earth, Flag, ChevronDown, Timer, BookOpen } from "lucide-react";
import ScrollFade from "../../components/scroll-fade";
import { flagRoutes, followInPage, href } from "../../navigation/site";
import { deck } from "./deck";
import { scopes, flagTitle } from "./modes";
import type { Settings, RoundProps } from "./use-flag-set";

const sizes = scopes.map((scope) => deck(scope).length);

export default function FlagPicker({
  round,
  finished,
  change,
}: {
  round: RoundProps["round"];
  finished: boolean;
  change: (settings: Settings) => void;
}) {
  const { scope, style, practice, retry } = round;
  const picker = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(practice);
  return (
    <>
      <button
        className="mode-switch glass"
        aria-label="Choose flag set"
        aria-description={scope.name + (practice ? ", practice" : ", timed")}
        aria-haspopup="dialog"
        onClick={() => {
          setDraft(practice);
          picker.current?.showModal();
        }}
      >
        <Earth className="map-icon" size={18} />
        <strong>{flagTitle(scope)}</strong>
        {practice && <span>{retry ? "Retry" : "Practice"}</span>}
        <ChevronDown size={16} />
      </button>
      <dialog
        className="picker"
        ref={picker}
        aria-label="Choose flag set"
        onClick={(e) => {
          if (e.target === picker.current) picker.current.close();
        }}
      >
        <div className="panel">
          <div className="segments" data-practice={draft}>
            <button aria-pressed={!draft} onClick={() => setDraft(false)}>
              <Timer size={17} />
              Timed
            </button>
            <button aria-pressed={draft} onClick={() => setDraft(true)}>
              <BookOpen size={17} />
              Practice
            </button>
          </div>
          <p>
            {draft
              ? "Take your time without a clock."
              : "Your first guess starts the clock."}
          </p>
          <ScrollFade className="maps">
            {scopes.map((item, i) => (
              <a
                key={item.id}
                className="button"
                href={href(flagRoutes[i])}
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
                        scope: item,
                        style,
                        practice: draft,
                        hard: round.hard,
                      });
                  })
                }
              >
                {item.id === "CA" || item.id === "US" ? (
                  <Flag size={18} />
                ) : (
                  <Earth size={18} />
                )}
                {item.id === "CA"
                  ? "Canada · Provinces & territories"
                  : item.name}
                <small>{sizes[i]}</small>
              </a>
            ))}
          </ScrollFade>
        </div>
      </dialog>
    </>
  );
}
