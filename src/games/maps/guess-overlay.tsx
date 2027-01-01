import { ArrowRight, Check, LoaderCircle, MapPin } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { normalize } from "../shared/normalize";
import type { GameRegion } from "../../types";
import { fresh, indexAnswers, type Continuation } from "./answers";

export function AnswerToast({ name }: { name: string }) {
  return (
    <span className="answer-toast" key={name}>
      <Check size={15} strokeWidth={2.6} aria-hidden="true" />
      <span>{name}</span>
    </span>
  );
}

type Props = {
  regions: GameRegion[];
  collected: GameRegion[];
  all: GameRegion[];
  disabled: boolean;
  loading: boolean;
  message: string;
  hintLetter?: string;
  cue?: string;
  success: boolean;
  onGuess: (region: GameRegion) => void;
};

export default function GuessOverlay({
  regions,
  collected,
  all,
  disabled,
  loading,
  message,
  hintLetter,
  cue,
  success,
  onGuess,
}: Props) {
  // A suggested letter follows the selected place until the player edits it.
  const [field, setField] = useState<
    | { status: "suggested" }
    | { status: "editing"; text: string }
    | { status: "rejected"; text: string; notice: string }
  >({ status: "suggested" });
  const guess = field.status === "suggested" ? (hintLetter ?? "") : field.text;
  const notice = field.status === "rejected" ? field.notice : "";
  const input = useRef<HTMLInputElement>(null);
  const answers = useMemo(() => indexAnswers(regions), [regions]);
  // The field clears on each new match. Remember only a possible continuation
  // so typing "ia" after "Niger" still works, even after the toast expires.
  const previous = useRef<Continuation>(fresh);

  useLayoutEffect(() => {
    if (!hintLetter) return;
    previous.current = fresh;
    setField((current) =>
      current.status !== "suggested" && current.text.trim()
        ? { status: "editing", text: current.text }
        : { status: "suggested" },
    );
    input.current?.focus({ preventScroll: true });
  }, [hintLetter]);

  // Focus in the same commit that enables the field. Globe setup can block
  // a passive effect long enough for the first key to go to the page.
  useLayoutEffect(() => {
    // Leave touch keyboards closed until the player taps the field.
    if (
      !disabled &&
      matchMedia("(pointer:fine)").matches &&
      !document.querySelector("dialog[open]")
    ) {
      input.current?.focus({ preventScroll: true });
    }
    const type = (event: KeyboardEvent) => {
      if (
        disabled ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.isComposing ||
        !/^\p{L}$/u.test(event.key) ||
        document.querySelector("dialog[open]") ||
        event.target instanceof HTMLInputElement
      )
        return;
      input.current?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", type);
    return () => window.removeEventListener("keydown", type);
  }, [disabled]);

  function check(text: string, submit: boolean) {
    const key = normalize(text);
    if (!key) {
      if (submit || !text) previous.current = fresh;
      setField({ status: "editing", text: "" });
      return;
    }

    // Explicit submission still reports a duplicate, even for a prefix.
    const { prefix, target, clear } = answers.match(
      key,
      previous.current,
      submit ? undefined : collected,
    );
    previous.current = submit ? fresh : prefix;
    if (submit && !clear) {
      const other = indexAnswers(all).names.get(key);
      setField({
        status: "rejected",
        text,
        notice: other
          ? `${other.name} is outside this round.`
          : "Try another name or spelling.",
      });
      input.current?.select();
      return;
    }
    setField({ status: "editing", text: clear ? "" : text });
    if (target) onGuess(target);
  }

  const accepted = success && !notice && !disabled;
  const text = disabled ? message : notice || message;
  return (
    <section className="guess-overlay">
      <p role="status" aria-atomic="true">
        {accepted ? (
          <AnswerToast name={text} />
        ) : (
          text && <span key={text}>{text}</span>
        )}
      </p>
      <form
        autoComplete="off"
        aria-busy={loading}
        onSubmit={(event) => {
          event.preventDefault();
          if (disabled) return;
          check(guess, true);
          input.current?.focus();
        }}
      >
        <MapPin size={22} strokeWidth={1.9} />
        {/* Keep address terms like "state" outside the field. Safari uses
            its label and placeholder for contact AutoFill even with off. */}
        <div className="guess-field">
          {cue && <span id="guess-cue">{cue}</span>}
          <input
            ref={input}
            id="guess"
            enterKeyHint="go"
            autoCapitalize="none"
            aria-label="Map quiz answer"
            aria-describedby={cue ? "guess-cue" : undefined}
            autoComplete="off"
            data-1p-ignore="true"
            data-lpignore="true"
            data-bwignore="true"
            data-form-type="other"
            autoCorrect="off"
            spellCheck={false}
            placeholder="Your guess…"
            value={loading ? "" : guess}
            disabled={disabled}
            onPointerDown={(event) => {
              // Focus before Safari pans to the old field position. The keyboard
              // already resizes the map, and a second pan leaves a gap below it.
              if (event.pointerType === "touch")
                event.currentTarget.focus({ preventScroll: true });
            }}
            onBlur={() => {
              previous.current = fresh;
            }}
            onChange={(e) => check(e.target.value, false)}
          />
        </div>
        <button
          aria-label={loading ? "Loading map" : "Submit"}
          type="submit"
          disabled={disabled}
        >
          {loading ? (
            <LoaderCircle className="map-loader" size={22} aria-hidden="true" />
          ) : (
            <ArrowRight size={22} />
          )}
        </button>
      </form>
    </section>
  );
}
