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
  bonus,
  bonusCount,
  playBonus,
}: Pick<
  FlagGame,
  | "progress"
  | "playAgain"
  | "retryMissed"
  | "bonus"
  | "bonusCount"
  | "playBonus"
> & {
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
      {playBonus && (
        <button className="secondary bonus-start" onClick={playBonus}>
          Play {bonusCount} bonus questions
        </button>
      )}
      {bonus && (
        <p role="status">
          Bonus · {bonus.found.size} of {bonus.cards.length} correct
        </p>
      )}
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
        {[...(bonus?.cards ?? []), ...cards].map((card, i) => {
          const extra = bonus && i < bonus.cards.length;
          return (
            <li key={card.id}>
              {extra && <small>Bonus</small>}
              <img src={card.image} loading="lazy" alt="" />
              {card.capital ? (
                <div>
                  <strong>{card.capital.place}</strong>
                  <div>{card.capital.cities.join(" / ")}</div>
                </div>
              ) : (
                card.name
              )}
              {(extra ? bonus.found : found).has(card.id) ? (
                <Check aria-label="Correct" size={18} />
              ) : i < played + (bonus?.cards.length ?? 0) ? (
                <X aria-label="Missed" size={18} />
              ) : (
                <small>Unplayed</small>
              )}
            </li>
          );
        })}
      </ScrollFade>
    </div>
  );
}
