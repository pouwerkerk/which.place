import { Check, Eye, ListOrdered, Plus, X } from "lucide-react";
import { useLayoutEffect, useRef, type CSSProperties } from "react";
import ScrollFade from "../../components/scroll-fade";
import type { GameMode, GameRegion } from "../../types";
import BonusInfo from "./bonus-info";
import type { Progress } from "./progress";
import "./answer-list.css";

type Props = {
  regions: GameRegion[];
  progress: Progress;
  finished: boolean;
  paused: boolean;
  onFocus: (region: GameRegion | null) => void;
  noun: GameMode["revealNoun"];
};

const headings = {
  countries: "Countries",
  states: "States",
  provinces: "Provinces and territories",
};

// A keyboard resize or column change can move a newly filled slot again.
function follow(row: HTMLLIElement | null) {
  if (!row) return;
  const viewport = row.closest(".answer-rows");
  if (!viewport) return;
  const observer = new ResizeObserver(() => {
    // Don't spend most of the highlight scrolling across the world roster.
    const list = viewport.getBoundingClientRect();
    const offset = row.getBoundingClientRect().top - list.top;
    const distant = offset < -list.height || offset > list.height * 2;
    row.scrollIntoView({
      block: "center",
      behavior: distant ? "instant" : "auto",
    });
  });
  observer.observe(row);
  observer.observe(viewport);
  return () => observer.disconnect();
}

export default function AnswerList({
  regions,
  progress: { guessed, assisted, feedback, focus },
  finished,
  paused,
  onFocus,
  noun,
}: Props) {
  // The round already sorts by name. Only earned bonuses get a slot.
  const places = regions.filter(
    (r) => !r.optional || guessed.has(r.id) || assisted.has(r.id),
  );
  let number = 0;
  const selected = useRef<HTMLLIElement>(null);
  const added = useRef<HTMLLIElement>(null);
  const latest = feedback.kind === "correct" ? feedback.id : null;
  useLayoutEffect(() => follow(selected.current), [focus]);
  useLayoutEffect(() => follow(added.current), [latest]);

  return (
    <section
      className="answer-list"
      style={
        {
          "--two": Math.ceil(places.length / 2),
          "--three": Math.ceil(places.length / 3),
          "--four": Math.ceil(places.length / 4),
        } as CSSProperties
      }
    >
      <div className="list-heading">
        <h2>{headings[noun]}</h2>
        <span>
          <ListOrdered size={16} /> A–Z
        </span>
      </div>
      <ScrollFade as="ol" aria-label="Answers" className="answer-rows">
        {places.map((region) => {
          if (!region.optional) number++;
          const found = guessed.has(region.id);
          const revealed = assisted.has(region.id);
          const known = found || revealed || finished;
          const active = region === focus.region;
          const recent = region.id === latest;
          const Icon = found ? Check : revealed ? Eye : X;
          const state = found ? "Found" : revealed ? "Revealed" : "Missed";
          return (
            <li
              key={region.id}
              ref={recent ? added : active ? selected : null}
              data-new={recent || undefined}
              data-selected={(active && !latest) || undefined}
            >
              <button
                type="button"
                disabled={paused || finished}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onFocus(active ? null : region)}
              >
                <span className="slot-number" aria-hidden="true">
                  {region.optional ? (
                    <Plus size={15} />
                  ) : (
                    String(number).padStart(2, "0")
                  )}
                </span>
                {known ? (
                  <>
                    <span>{region.name}</span>
                    {region.optional && <small>Bonus</small>}
                    <span className="sr-only">{state}</span>
                    <Icon size={17} className={state.toLowerCase()} />
                  </>
                ) : (
                  <>
                    <span className="sr-only">Unnamed place {number}</span>
                    <span className="blank" />
                  </>
                )}
              </button>
              {region.optional && known && <BonusInfo region={region} />}
            </li>
          );
        })}
      </ScrollFade>
    </section>
  );
}
