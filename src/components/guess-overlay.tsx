import { ArrowRight, Check, LoaderCircle, MapPin } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { GameRegion } from "../types";
import { indexAnswers, normalize } from "../utils/answers";

// Keep a shorter answer editable while the player finishes a longer one.
const prefixDelay = 500;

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
  all: GameRegion[];
  disabled: boolean;
  loading: boolean;
  message: string;
  hintLetter?: string;
  success: boolean;
  onGuess: (region: GameRegion) => void;
};

export default function GuessOverlay({
  regions,
  all,
  disabled,
  loading,
  message,
  hintLetter,
  success,
  onGuess,
}: Props) {
  // A suggested letter follows the selected place until the player edits it.
  const [typed, setTyped] = useState<string | null>(null);
  const guess = typed ?? hintLetter ?? "";
  const [focused, setFocused] = useState(false);
  const [notice, setNotice] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const { names, prefixes } = useMemo(() => indexAnswers(regions), [regions]);
  const currentKey = normalize(guess);
  const pending = prefixes.has(currentKey) ? names.get(currentKey) : undefined;

  // A previous toast expiring can re-render the map during the grace period.
  // Use the current round state without restarting the delay.
  const answer = useRef(onGuess);
  useLayoutEffect(() => {
    answer.current = onGuess;
  }, [onGuess]);

  useEffect(() => {
    if (!pending || disabled || !focused) return;
    const timer = window.setTimeout(() => {
      setTyped("");
      answer.current(pending);
    }, prefixDelay);
    return () => window.clearTimeout(timer);
  }, [pending, guess, disabled, focused]);

  useLayoutEffect(() => {
    if (!hintLetter) return;
    setTyped((current) => (current?.trim() ? current : null));
    setNotice("");
    input.current?.focus({ preventScroll: true });
  }, [hintLetter]);

  useEffect(() => {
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
    const target = names.get(key);
    setTyped(text);
    setNotice("");
    if (!key) return;
    // Typing a new name immediately after a match shouldn't eat its first
    // letter. Keep extending "Niger" for "Nigeria", but split "NigerK…".
    if (
      !submit &&
      pending &&
      text.startsWith(guess) &&
      !target &&
      !prefixes.has(key)
    ) {
      setTyped(text.slice(guess.length));
      onGuess(pending);
      return;
    }
    if (!target) {
      if (submit) {
        const other = indexAnswers(all).names.get(key);
        setNotice(
          other
            ? `${other.name} is outside this round.`
            : "Try another name or spelling.",
        );
        input.current?.select();
      }
      return;
    }
    if (!submit && prefixes.has(key)) return;
    setTyped("");
    onGuess(target);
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
        <input
          ref={input}
          id="guess"
          enterKeyHint="go"
          autoCapitalize="none"
          aria-label="Map quiz answer"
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
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => check(e.target.value, false)}
        />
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
