import { useState } from "react";
import { ChevronDown } from "lucide-react";

const labels = {
  correct: "Correct answer",
  wrong: "Wrong answer",
  skip: "Skip",
};
export type Outcome = keyof typeof labels;
const choices = [0, 1, 2, 3, 4, 5, "manual"] as const;
export type Delay = (typeof choices)[number];
export type Delays = Record<Outcome, Delay>;
const key = "which.place.flags.autoAdvance";
const defaults: Delays = { correct: 0, wrong: 3, skip: 0 };

export function milliseconds(delay: Delay) {
  return delay === "manual" ? 0 : delay * 1000;
}

function savedDelays(): Delays {
  try {
    // The original single preference only applied to correct answers and skips.
    const previous = localStorage.getItem(key);
    function read(kind: Outcome) {
      const value =
        localStorage.getItem(key + "." + kind) ??
        (kind === "wrong" ? null : previous);
      return (
        choices.find((choice) => String(choice) === value) ?? defaults[kind]
      );
    }
    return {
      correct: read("correct"),
      wrong: read("wrong"),
      skip: read("skip"),
    };
  } catch {
    return defaults;
  }
}

export function useAdvanceSettings() {
  const [delays, setDelays] = useState(savedDelays);
  function changeDelay(kind: Outcome, value: Delay) {
    setDelays((current) => ({ ...current, [kind]: value }));
    try {
      localStorage.setItem(key + "." + kind, String(value));
    } catch {
      // The current game still remembers the choice across rounds.
    }
  }
  return { delays, changeDelay };
}

export function AdvanceSettings({
  delays,
  changeDelay,
}: ReturnType<typeof useAdvanceSettings>) {
  return (
    <fieldset className="advance-setting">
      <legend className="sr-only">Auto-advance</legend>
      {(Object.keys(labels) as Outcome[]).map((kind) => (
        <label key={kind}>
          {labels[kind]}
          <span>
            <select
              value={delays[kind]}
              onChange={(event) =>
                changeDelay(kind, choices[event.currentTarget.selectedIndex])
              }
            >
              {choices.map((value) => (
                <option key={value} value={value}>
                  {value === "manual"
                    ? "Manual"
                    : value === 0
                      ? "Immediate"
                      : value === 1
                        ? "1 second"
                        : value + " seconds"}
                </option>
              ))}
            </select>
            <ChevronDown size={15} />
          </span>
        </label>
      ))}
    </fieldset>
  );
}
