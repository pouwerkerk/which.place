import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  ListCheck,
  MapPin,
  X,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { AnswerToast } from "./guess-overlay";
import ScrollFade from "../../components/scroll-fade";
import { formatTime } from "../../components/timer-card";
import type { GameRegion } from "../../types";
import BonusInfo from "./bonus-info";
import { describeBonus, type MapSummary } from "./progress";

type Props = {
  elapsed?: number | null;
  lastAnswer?: string;
  comparison: ReactNode;
  regions: GameRegion[];
  guessed: Set<string>;
  assisted: Set<string>;
  summary: MapSummary;
  finished: boolean;
  onReveal: () => void;
  onFocus: (region: GameRegion) => void;
  alphabetical: boolean;
  browse?: (direction: "west" | "east") => void;
  onRetry: () => void;
  toggleRegion?: (region: GameRegion) => void;
};

// Leave a visible gap for the last few places, wider than the round line caps.
const fullest = 0.96;

export default function ProgressCard({
  comparison,
  elapsed,
  lastAnswer,
  regions,
  guessed,
  assisted,
  summary,
  finished,
  onReveal,
  onFocus,
  alphabetical,
  browse,
  onRetry,
  toggleRegion,
}: Props) {
  const panel = useRef<HTMLDialogElement>(null);
  const [review, setReview] = useState(false);
  const { count, total, missed, remaining, revealed, collected } = summary;
  const items = toggleRegion
    ? regions
    : review && finished
      ? missed
      : collected;
  const bonus = describeBonus(summary.bonus);
  useEffect(() => {
    if (finished || toggleRegion) {
      setReview(finished && missed.length > 0);
      panel.current?.showModal();
    }
  }, [finished]);

  const description =
    `${count} of ${total} found` + (revealed ? `, ${revealed} revealed` : "");
  const done = (count + revealed) / (total || 1);
  const scale = remaining.length ? Math.min(1, fullest / done) : 1;
  // Found sits on top of revealed, so its cap can never hide a whole segment.
  const arcs = [
    { kind: "revealed", end: done * scale },
    { kind: "found", end: (count / (total || 1)) * scale },
  ];
  return (
    <section className="progress-card">
      <div className="progress-header">
        <button
          className="score-button"
          aria-label="List"
          aria-description={description}
          aria-haspopup="dialog"
          onClick={() => panel.current?.showModal()}
        >
          <span className="meter">
            <svg viewBox="0 0 44 44" aria-hidden="true">
              <circle cx="22" cy="22" r="20" />
              {arcs.map(({ kind, end }) => (
                <circle
                  key={kind}
                  data-kind={kind}
                  cx="22"
                  cy="22"
                  r="20"
                  pathLength="1"
                  strokeDasharray="1"
                  strokeDashoffset={1 - end}
                  // A zero-length arc would still paint its round cap.
                  visibility={end ? undefined : "hidden"}
                />
              ))}
            </svg>
            <ListCheck size={19} />
          </span>
          <span className="score">
            <strong key={count}>{count}</strong>
            <span className="slash">/</span>
            {total}{" "}
            <small>{browse ? remaining.length + " left" : "Found"}</small>
          </span>
          {!browse && <ChevronRight size={16} />}
        </button>
        {browse && (
          <div
            className="browse-places"
            role="group"
            aria-label={`${remaining.length} ${remaining.length === 1 ? "place" : "places"} left`}
          >
            {(["west", "east"] as const).map((direction) => {
              const Icon = direction === "west" ? ChevronLeft : ChevronRight;
              const label = alphabetical
                ? direction === "west"
                  ? "Previous missing place"
                  : "Next missing place"
                : `Find a missing place to the ${direction}`;
              return (
                <button
                  key={direction}
                  title={label}
                  aria-label={label}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => browse(direction)}
                >
                  <Icon size={20} />
                </button>
              );
            })}
          </div>
        )}
      </div>
      <dialog
        ref={panel}
        className="drawer"
        aria-label="Your places"
        onClick={(e) => {
          if (e.target === panel.current) panel.current.close();
        }}
      >
        <div className="panel">
          <div className="panel-heading">
            <h2>{finished ? "Round complete" : "Your places"}</h2>
            <button
              className="round-button"
              aria-label="Close list"
              onClick={() => panel.current?.close()}
            >
              <X size={20} />
            </button>
          </div>
          <strong className="drawer-score">
            {count} of {total} found
            {elapsed != null && <span>{formatTime(elapsed)}</span>}
          </strong>
          <progress
            value={count}
            max={total || 1}
            aria-label="Found"
            aria-valuetext={description}
            style={{ "--done": `${done * 100}%` } as CSSProperties}
          />
          <p>
            {lastAnswer ? (
              <AnswerToast name={lastAnswer} />
            ) : (
              <>
                {remaining.length} left · {revealed} revealed
                {bonus && <span>{bonus}</span>}
              </>
            )}
          </p>
          {comparison}
          {finished && (
            <div className="segments" data-practice={review}>
              <button aria-pressed={!review} onClick={() => setReview(false)}>
                Collected
              </button>
              <button aria-pressed={review} onClick={() => setReview(true)}>
                Missed ({missed.length})
              </button>
            </div>
          )}
          <ScrollFade as="ul" className="places">
            {!items.length && (
              <li className="empty">
                <MapPin size={26} />
                {finished
                  ? "No places in this list."
                  : "The places you name will appear here."}
              </li>
            )}
            {items.map((region) => (
              <li key={region.id}>
                {toggleRegion && (
                  <input
                    type="checkbox"
                    aria-label={region.name}
                    checked={guessed.has(region.id)}
                    onChange={() => toggleRegion(region)}
                  />
                )}
                <button
                  className="region-toggle"
                  onClick={() => {
                    panel.current?.close();
                    onFocus(region);
                  }}
                >
                  {guessed.has(region.id) ? (
                    <Check size={17} className="found" />
                  ) : assisted.has(region.id) ? (
                    <Eye size={17} className="revealed" />
                  ) : (
                    <MapPin size={17} />
                  )}
                  {region.name}
                  {region.optional && <small>Bonus</small>}
                  <ChevronRight size={15} />
                </button>
                {region.optional && <BonusInfo region={region} />}
              </li>
            ))}
          </ScrollFade>
          {!finished && (
            <button
              className="secondary"
              onClick={() => {
                panel.current?.close();
                onReveal();
              }}
            >
              Finish &amp; show answers
            </button>
          )}
          {finished && missed.length > 0 && (
            <button
              className="primary"
              onClick={() => {
                panel.current?.close();
                onRetry();
              }}
            >
              Practice missed places
            </button>
          )}
        </div>
      </dialog>
    </section>
  );
}
