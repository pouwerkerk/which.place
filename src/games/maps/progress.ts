import type { GameRegion } from "../../types";

type Feedback =
  | { kind: "idle" }
  | { kind: "duplicate"; message: string; hinted: boolean }
  | { kind: "correct" | "revealed" | "hint"; message: string };

export function hasHint(feedback: Feedback) {
  return (
    feedback.kind === "hint" ||
    (feedback.kind === "duplicate" && feedback.hinted)
  );
}

export type Progress = {
  guessed: Set<string>;
  assisted: Set<string>;
  focus: { region: GameRegion | null };
  feedback: Feedback;
};

export function initialProgress(): Progress {
  return {
    guessed: new Set(),
    assisted: new Set(),
    focus: { region: null },
    feedback: { kind: "idle" },
  };
}

type ProgressEvent =
  | { type: "focus"; region: GameRegion | null }
  | { type: "hint" }
  | { type: "expire"; feedback: Feedback }
  | { type: "guess" | "reveal" | "debugToggle"; region: GameRegion };

export function transitionProgress(
  state: Progress,
  event: ProgressEvent,
): Progress {
  const { guessed, assisted, focus } = state;
  switch (event.type) {
    case "focus":
      return {
        ...state,
        focus: { region: event.region },
        feedback: { kind: "idle" },
      };
    case "hint": {
      const region = focus.region;
      if (!region || guessed.has(region.id) || assisted.has(region.id))
        return state;
      return {
        ...state,
        feedback: {
          kind: "hint",
          message: `Starts with ${region.name[0]} · ${region.name.length} characters`,
        },
      };
    }
    case "expire":
      return state.feedback === event.feedback &&
        state.feedback.kind === "correct"
        ? { ...state, feedback: { kind: "idle" } }
        : state;
    case "debugToggle": {
      const next = new Set(guessed);
      if (next.has(event.region.id)) next.delete(event.region.id);
      else next.add(event.region.id);
      return { ...state, guessed: next };
    }
    case "guess":
    case "reveal": {
      const { region } = event;
      if (guessed.has(region.id) || assisted.has(region.id)) {
        return {
          ...state,
          feedback: {
            kind: "duplicate",
            hinted: hasHint(state.feedback),
            message: `${region.name} was already ${guessed.has(region.id) ? "found" : "revealed"}.`,
          },
        };
      }
      if (event.type === "reveal")
        return {
          ...state,
          assisted: new Set(assisted).add(region.id),
          focus: { region },
          feedback: { kind: "revealed", message: `Revealed ${region.name}.` },
        };
      return {
        ...state,
        guessed: new Set(guessed).add(region.id),
        feedback: {
          kind: "correct",
          message: region.name + (region.optional ? " · Bonus" : ""),
        },
      };
    }
  }
}
