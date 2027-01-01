import { Compass, Eye, Lightbulb, RotateCcw } from "lucide-react";
import PauseActions from "../../components/pause-actions";
import { formatTime } from "../../components/timer-card";
import GuessOverlay from "./guess-overlay";
import { describeBonus, hasHint } from "./progress";
import type { AnswerPanelProps } from "./use-map-game";

export default function AnswerPanel({
  round,
  phase,
  started,
  practice,
  loading,
  disabled,
  regions,
  all,
  progress,
  summary,
  revealNoun,
  resume,
  requestFinish,
  requestReveal,
  locateMissing,
  guess,
  showHint,
  playAgain,
  compact,
}: AnswerPanelProps & { compact: boolean }) {
  const { focus, guessed, assisted, feedback } = progress;
  const hint = hasHint(feedback);
  const success = feedback.kind === "correct";
  const finished = phase.status === "finished";
  const paused = phase.status === "paused";
  const target = focus.region;
  const known = target && (guessed.has(target.id) || assisted.has(target.id));
  const result = finished
    ? [
        !summary.missed.length
          ? "All places found!"
          : `${summary.count} of ${summary.total} found`,
        summary.revealed ? `${summary.revealed} revealed` : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  const time =
    finished && !practice ? formatTime(phase.run.elapsedMs ?? 0) : "";
  const bonus = finished ? describeBonus(summary.bonus) : "";
  const noun =
    revealNoun === "provinces"
      ? "province or territory"
      : revealNoun === "states"
        ? "state"
        : "country";
  const selected = target && !known;
  const prompt = started
    ? ""
    : practice
      ? `Guess a ${noun}. Hints are on.`
      : `Guess a ${noun} to start the clock.`;
  const message = loading
    ? "Loading map…"
    : feedback.kind !== "idle"
      ? feedback.message
      : known
        ? target.name
        : prompt;

  return (
    <div className="bottom">
      {!disabled && (practice || (target && !known)) && (
        <div className="place-actions">
          {practice && (!target || known) && summary.remaining.length > 0 && (
            <button
              className="locate"
              aria-label="Locate a missing place"
              onClick={locateMissing}
            >
              <Compass size={16} />
              {compact ? "Locate" : "Locate a missing place"}
            </button>
          )}
          {target && !known && (
            <>
              <span className="hint-target" id="hint-target">
                <span className="sr-only">
                  Hints for the highlighted {noun}
                </span>
                <span aria-hidden="true">Selection</span>
              </span>
              <button
                aria-describedby="hint-target"
                onClick={showHint}
                disabled={hint}
              >
                <Lightbulb size={16} />
                <span className={compact ? "sr-only" : undefined}>
                  First letter
                </span>
              </button>
              <button
                aria-describedby="hint-target"
                onClick={() => requestReveal(target)}
              >
                <Eye size={16} />
                <span className={compact ? "sr-only" : undefined}>
                  Reveal place
                </span>
              </button>
            </>
          )}
        </div>
      )}
      <div hidden={!loading && (paused || finished)}>
        <GuessOverlay
          key={round}
          cue={
            selected
              ? "Name any " + (revealNoun === "provinces" ? "place" : noun)
              : undefined
          }
          hintLetter={hint ? target?.name[0] : undefined}
          regions={regions}
          collected={summary.collected}
          all={all}
          disabled={disabled}
          loading={loading}
          success={success}
          message={message}
          onGuess={guess}
        />
      </div>
      {!loading && (paused || finished) && (
        <div className="recap glass">
          {paused ? (
            <>
              <strong>
                <span>Round </span>paused
              </strong>
              <PauseActions giveUp={requestFinish} resume={resume} />
            </>
          ) : (
            <>
              <strong>
                {result}
                {time && (
                  <>
                    <i> · </i>
                    <time data-wrap={!!summary.revealed || undefined}>
                      {time}
                    </time>
                  </>
                )}
                {bonus && <small>{bonus}</small>}
              </strong>
              <button className="primary" onClick={playAgain}>
                <RotateCcw size={16} />
                Play again
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
