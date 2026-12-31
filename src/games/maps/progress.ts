import type { GameRegion } from "../../types";

type Feedback =
  | { kind: "idle" }
  | { kind: "duplicate"; message: string; hinted: boolean }
  | { kind: "correct"; message: string; id: string }
  | { kind: "revealed" | "hint"; message: string };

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

// Revealing a required place removes it from play but keeps it in the
// missed list for practice. Bonuses never block completion or enter retries.
export function summarizeProgress(
  regions: GameRegion[],
  guessed: Set<string>,
  assisted: Set<string>,
) {
  const required = regions.filter((place) => !place.optional);
  const missed = required.filter((place) => !guessed.has(place.id));
  const remaining = missed.filter((place) => !assisted.has(place.id));
  return {
    total: required.length,
    count: required.length - missed.length,
    missed,
    remaining,
    revealed: missed.length - remaining.length,
    collected: regions.filter(
      (place) => guessed.has(place.id) || assisted.has(place.id),
    ),
    bonus: {
      found: regions.filter((r) => r.optional && guessed.has(r.id)).length,
      revealed: regions.filter((r) => r.optional && assisted.has(r.id)).length,
    },
  };
}
export type MapSummary = ReturnType<typeof summarizeProgress>;

// Leave out the parts that are zero. No bonuses means no text.
export function describeBonus({ found, revealed }: MapSummary["bonus"]) {
  const parts = [
    found ? `${found} found` : "",
    revealed ? `${revealed} revealed` : "",
  ].filter(Boolean);
  return parts.length ? "Bonus: " + parts.join(" · ") : "";
}

// Wrap at the ends of the alphabet or the opposite meridian.
// Keep the selected place as the anchor even just after it was answered.
export function adjacentRemaining(
  remaining: GameRegion[],
  anchor: GameRegion | null,
  direction: "west" | "east",
  order: number | "alphabetical",
) {
  if (!remaining.length) return null;
  const step = direction === "east" ? 1 : -1;
  if (order === "alphabetical") {
    // The roster (including retries) is already sorted by name.
    const places = step === 1 ? remaining : [...remaining].reverse();
    if (!anchor) return places[0];
    return (
      places.find((r) => step * r.name.localeCompare(anchor.name) > 0) ??
      places[0]
    );
  }
  const longitude = (place: GameRegion) =>
    ((place.center?.lng ?? 0) - order + 540) % 360;
  const compare = (a: GameRegion, b: GameRegion) =>
    step * (longitude(a) - longitude(b) || a.id.localeCompare(b.id));
  const places = [...remaining].sort(compare);
  if (!anchor) return places[0];
  return places.find((place) => compare(place, anchor) > 0) ?? places[0];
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
          id: region.id,
          message: region.name + (region.optional ? " · Bonus" : ""),
        },
      };
    }
  }
}
