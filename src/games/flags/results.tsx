import { Check, RotateCcw, X } from "lucide-react";
import ScrollFade from "../../components/scroll-fade";
import { RunComparison } from "../../components/run-history";
import { formatTime } from "../../components/timer-card";
import type { Run } from "../shared/run-history";
import type { FlagGame } from "./use-flag-game";
import type { RoundProps } from "./use-flag-set";

export default function FlagResults({
  result,
  progress,
  history,
  openHistory,
  playAgain,
  retryMissed,
}: Pick<FlagGame, "progress" | "playAgain" | "retryMissed"> & {
  result: Run;
  history: RoundProps["history"];
  openHistory: () => void;
}) {
  const { cards, found, attempted, missed } = progress;
  const played = attempted.length;
  const last = played === cards.length ? cards[played - 1] : null;
  return (
    <div className="flag-end">
      <div className="flag-label">Round complete</div>
      <h2>
        {result.found} of {result.total} correct
      </h2>
      {last && (
        <p role="status">
          {last.capital ? last.capital.place : "Last flag"} ·{" "}
          {last.capital?.cities.join(" / ") ?? last.name} ·{" "}
          {found.has(last.id) ? "Correct!" : "Not quite"}
        </p>
      )}
      <p>
        {played} attempted
        {result.elapsedMs === null ? "" : " · " + formatTime(result.elapsedMs)}
      </p>
      <div className="flag-actions">
        {!!missed.length && (
          <button className="primary" onClick={retryMissed}>
            Retry {missed.length} missed
          </button>
        )}
        <button className="secondary" onClick={playAgain}>
          <RotateCcw size={16} />
          Play again
        </button>
      </div>
      <RunComparison
        run={result}
        runs={history.runs}
        temporary={history.temporary}
        open={openHistory}
      />
      <ScrollFade as="ol" className="flag-review" aria-label="Review answers">
        {cards.map((card, i) => (
          <li key={card.id}>
            <img src={card.image} loading="lazy" alt="" />
            {card.capital ? (
              <div>
                <strong>{card.capital.place}</strong>
                <div>{card.capital.cities.join(" / ")}</div>
              </div>
            ) : (
              card.name
            )}
            {found.has(card.id) ? (
              <Check aria-label="Correct" size={18} />
            ) : i < played ? (
              <X aria-label="Missed" size={18} />
            ) : (
              <small>Unplayed</small>
            )}
          </li>
        ))}
      </ScrollFade>
    </div>
  );
}
