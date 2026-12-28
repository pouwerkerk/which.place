import type { Run } from "./run-history";

// Elapsed time is a measurement, never a signal that a player has started.
export type Phase =
  | { status: "ready" }
  | { status: "running"; elapsed: number; since: number }
  | { status: "paused"; elapsed: number }
  | { status: "practice" }
  | { status: "finished"; run: Run };

export type RoundEvent =
  | { type: "start"; practice: boolean; now: number }
  | { type: "pause"; now: number }
  | { type: "finish"; run: Run }
  | { type: "reset" };

export function elapsedAt(phase: Phase, now: number) {
  switch (phase.status) {
    case "ready":
    case "practice":
      return 0;
    case "running":
      return phase.elapsed + Math.max(0, now - phase.since);
    case "paused":
      return phase.elapsed;
    case "finished":
      return phase.run.elapsedMs ?? 0;
  }
}

export function transitionRound(phase: Phase, event: RoundEvent): Phase {
  switch (event.type) {
    case "reset":
      return { status: "ready" };
    case "start":
      if (phase.status === "ready" && event.practice)
        return { status: "practice" };
      if (phase.status !== "ready" && phase.status !== "paused") return phase;
      return {
        status: "running",
        elapsed: elapsedAt(phase, event.now),
        since: event.now,
      };
    case "pause":
      return phase.status === "running"
        ? { status: "paused", elapsed: elapsedAt(phase, event.now) }
        : phase;
    case "finish":
      return phase.status === "finished"
        ? phase
        : { status: "finished", run: event.run };
  }
}
