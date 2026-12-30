import { useEffect, useState } from "react";
import { Check, SkipForward, X } from "lucide-react";
import type { Notice } from "./turn";
import type { Outcome } from "./advance";

export function FlagToast({
  notice,
  match,
}: {
  notice: Notice;
  match: boolean;
}) {
  const { feedback, card } = notice;
  const icons: Record<Outcome, typeof Check> = {
    correct: Check,
    wrong: X,
    skip: SkipForward,
  };
  const Icon = icons[feedback.kind];
  return (
    <div
      role="status"
      aria-atomic="true"
      className="flag-toast"
      data-kind={feedback.kind}
      key={card.id}
    >
      <Icon size={17} />
      {feedback.kind === "skip" ? (
        "Saved for later"
      ) : (
        <>
          <img alt="" src={card.image} />
          <div>
            <strong>
              {feedback.kind === "correct" ? "Correct" : "Not quite"} ·{" "}
              {card.capital
                ? card.capital.place + " · " + card.capital.cities.join(" / ")
                : card.name}
            </strong>
            {feedback.kind === "wrong" && (
              <small>
                {match ? "You chose " : "You typed "}
                {feedback.chosen}
              </small>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export function AdvanceCountdown({
  advanceMs,
  advance,
  timeLeft,
}: {
  advanceMs: number;
  advance: () => void;
  timeLeft: React.RefObject<number>;
}) {
  const [remaining, setRemaining] = useState(() => timeLeft.current);

  useEffect(() => {
    let previous = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const elapsed = now - previous;
      previous = now;
      if (document.querySelector("dialog[open]")) return;
      timeLeft.current -= elapsed;
      if (timeLeft.current <= 0) {
        window.clearInterval(timer);
        advance();
      } else setRemaining(timeLeft.current);
    }, 40);
    return () => window.clearInterval(timer);
  }, [advance, timeLeft]);

  const seconds = Math.ceil(remaining / 1000);
  return (
    <button
      className="primary advance"
      aria-label="Next"
      aria-description={`Advancing automatically in ${seconds} second${seconds === 1 ? "" : "s"}`}
      title="Go to the next question now"
      onClick={advance}
    >
      <i
        aria-hidden="true"
        style={{ "--left": remaining / advanceMs } as React.CSSProperties}
      />
      Next in {seconds}s
    </button>
  );
}
