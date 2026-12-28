import { Check, ChevronRight, Eye, ListCheck, MapPin, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnswerToast } from "./guess-overlay";
import ScrollFade from "../../components/scroll-fade";
import { formatTime } from "../../components/timer-card";
import type { GameRegion } from "../../types";

type Props = {
  elapsed?: number | null;
  lastAnswer?: string;
  comparison: ReactNode;
  regions: GameRegion[];
  guessed: Set<string>;
  assisted: Set<string>;
  remaining: GameRegion[];
  finished: boolean;
  onReveal: () => void;
  onFocus: (region: GameRegion) => void;
  onRetry: () => void;
  toggleRegion?: (region: GameRegion) => void;
};

export default function ProgressCard({
  comparison,
  elapsed,
  lastAnswer,
  regions,
  guessed,
  assisted,
  remaining,
  finished,
  onReveal,
  onFocus,
  onRetry,
  toggleRegion,
}: Props) {
  const panel = useRef<HTMLDialogElement>(null);
  const [review, setReview] = useState(false);
  const required = regions.filter((r) => !r.optional);
  const total = required.length;
  const count = required.filter((r) => guessed.has(r.id)).length;
  const missed = required.filter((r) => !guessed.has(r.id));
  const collected = regions.filter(
    (r) => guessed.has(r.id) || assisted.has(r.id),
  );
  const items = toggleRegion
    ? regions
    : review && finished
      ? missed
      : collected;
  useEffect(() => {
    if (finished || toggleRegion) {
      setReview(finished && missed.length > 0);
      panel.current?.showModal();
    }
  }, [finished]);
  return (
    <section className="progress-card">
      <button
        className="progress-header"
        aria-label="List"
        aria-description={`${count} of ${total} found`}
        aria-haspopup="dialog"
        onClick={() => panel.current?.showModal()}
      >
        <span className="meter">
          <svg viewBox="0 0 44 44" aria-hidden="true">
            <circle cx="22" cy="22" r="20" />
            <circle
              cx="22"
              cy="22"
              r="20"
              pathLength="1"
              strokeDasharray="1"
              strokeDashoffset={1 - count / (total || 1)}
            />
          </svg>
          <ListCheck size={19} />
        </span>
        <span className="score">
          <strong key={count}>{count}</strong>
          <span className="slash">/</span>
          {total}
          <small>Found</small>
        </span>
        <ChevronRight size={16} />
      </button>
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
          <progress value={count} max={total || 1} aria-label="Found" />
          <p>
            {lastAnswer ? (
              <AnswerToast name={lastAnswer} />
            ) : (
              <>
                {remaining.length} left · {guessed.size - count} bonus ·{" "}
                {assisted.size} revealed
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
