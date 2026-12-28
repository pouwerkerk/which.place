import { useEffect } from "react";
import { ArrowRight, Check, Flag, SkipForward, X } from "lucide-react";
import { normalize } from "../shared/normalize";
import type { Card } from "./deck";
import type { Scope } from "./modes";
import { FlagToast, AdvanceCountdown } from "./feedback";
import { milliseconds } from "./advance";
import type { FlagGame } from "./use-flag-game";

export default function FlagQuestion({
  scope,
  question,
}: {
  scope: Scope;
  question: FlagGame["question"];
}) {
  const {
    input,
    target,
    index,
    match,
    options,
    turn,
    timeLeft,
    last,
    instant,
    submit,
    edit,
    skip,
    next,
    requestFinish,
  } = question;
  const typed = turn.status === "lastAnswer" ? "" : turn.typed;
  const notice = turn.status === "question" ? turn.notice : null;
  const feedback = turn.status === "question" ? null : turn.feedback;
  const skipping = feedback?.kind === "skip";
  const answer = skipping ? null : feedback;
  const advanceMs = turn.status === "waiting" ? milliseconds(turn.delay) : 0;
  const noun =
    scope.id === "US"
      ? "state"
      : scope.id === "CA"
        ? "province or territory"
        : "country";
  useEffect(() => {
    if (!match && matchMedia("(pointer:fine)").matches)
      input.current?.focus({ preventScroll: true });
  }, [match, input]);

  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (
        event.repeat ||
        event.metaKey ||
        event.altKey ||
        event.ctrlKey ||
        event.isComposing ||
        document.querySelector("dialog[open]")
      )
        return;
      if (
        feedback &&
        event.key === "Enter" &&
        !(
          event.target instanceof HTMLButtonElement ||
          event.target instanceof HTMLAnchorElement
        )
      ) {
        event.preventDefault();
        next();
      } else if (match && /^[1-6]$/.test(event.key)) {
        submit(options[Number(event.key) - 1].name);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const status = answer?.kind === "correct" ? "Correct!" : "Not quite";

  return (
    <>
      <div className="flag-prompt" aria-live="polite">
        <div className="flag-label">
          {match ? "Find the flag of" : "Name the " + noun}
        </div>
        {match ? (
          <h2 className={target.name.length > 20 ? "long" : ""}>
            {target.name}
          </h2>
        ) : (
          <FlagArt key={target.id} card={target} alt={"Flag " + (index + 1)} />
        )}
      </div>
      {match ? (
        <div className="flag-grid">
          {options.map((card, i) => {
            const right = answer && card.id === target.id;
            const wrong = !right && answer?.chosen === card.name;
            return (
              <button
                key={card.id}
                type="button"
                className={right ? "right" : wrong ? "wrong" : ""}
                aria-label={answer ? card.name : "Flag " + (i + 1)}
                disabled={!!feedback}
                onClick={() => submit(card.name)}
              >
                <FlagArt card={card} />
                {right ? <Check /> : wrong ? <X /> : <kbd>{i + 1}</kbd>}
              </button>
            );
          })}
        </div>
      ) : (
        <form
          className="flag-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (feedback) next();
            else if (normalize(typed)) submit(typed.trim());
          }}
        >
          <input
            ref={input}
            aria-label={"Name the " + noun}
            placeholder={"Type the " + noun + "…"}
            autoComplete="off"
            spellCheck={false}
            autoCorrect="off"
            data-1p-ignore="true"
            value={typed}
            readOnly={!!feedback}
            onChange={(e) => edit(e.target.value)}
          />
          <button
            className="primary"
            aria-label={feedback ? "Continue" : "Submit"}
            disabled={!feedback && !normalize(typed)}
          >
            <ArrowRight size={21} />
          </button>
        </form>
      )}
      <div className="flag-footer" data-instant={!feedback && instant}>
        {notice && <FlagToast notice={notice} match={match} />}
        <span role="status" className={answer?.kind === "correct" ? "hit" : ""}>
          {skipping && "Saved for later"}
          {answer && (
            <>
              {status} · {target.name}
              {match &&
                answer.kind === "wrong" &&
                " · You chose " + answer.chosen}
            </>
          )}
        </span>
        {advanceMs > 0 ? (
          <AdvanceCountdown
            key={advanceMs}
            advanceMs={advanceMs}
            advance={next}
            timeLeft={timeLeft}
          />
        ) : feedback ? (
          <button className="primary" onClick={next}>
            Next
            <ArrowRight size={16} />
          </button>
        ) : last ? (
          <button className="skip finish" onClick={requestFinish}>
            Finish round
            <Flag size={16} />
          </button>
        ) : (
          <button
            className="skip"
            onClick={skip}
            title="Move this flag to the end of the round"
          >
            Skip
            <SkipForward size={16} />
          </button>
        )}
      </div>
    </>
  );
}
function FlagArt({ card, alt = "" }: { card: Card; alt?: string }) {
  // Follow the transparent edges of Nepal and Ohio rather than their bounding boxes.
  const shaped = card.id === "NP" || card.id === "US-OH";
  return (
    <span
      className={shaped ? "flag-art shaped" : "flag-art"}
      style={{ "--ratio": card.aspect } as React.CSSProperties}
    >
      <img src={card.image} alt={alt} draggable={false} />
      <span
        className="flag-weave"
        style={shaped ? { maskImage: `url("${card.image}")` } : undefined}
      />
    </span>
  );
}
