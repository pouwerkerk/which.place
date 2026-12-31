import { cardModes } from "../flags/modes";
import GAME_MODES from "../maps/modes";
import type { Place } from "../../types";

export const historyKey = "which.place.runs.v1";
export const historyLimit = 200;

export type Run = {
  id: string;
  finishedAt: number;
  modeId: string;
  kind: "timed" | "practice" | "retry";
  retryIds?: string;
  total: number;
  found: number;
  bonus: number;
  // Every reveal, bonuses included. Runs saved before the split was recorded
  // have no bonusRevealed, so never present their count as required places.
  revealed: number;
  bonusRevealed?: number;
  elapsedMs: number | null;
};

export function scoreRun(
  modeId: string,
  regions: Place[],
  guessed: Set<string>,
  assisted: Set<string>,
  elapsedMs: number | null,
  retry: boolean,
): Run {
  const required = regions.filter((region) => !region.optional);
  const found = required.filter((region) => guessed.has(region.id)).length;
  return {
    // randomUUID is unavailable on some HTTP origins.
    id:
      crypto.randomUUID?.() ??
      crypto.getRandomValues(new Uint32Array(4)).join("-"),
    finishedAt: Date.now(),
    modeId,
    kind: retry ? "retry" : elapsedMs === null ? "practice" : "timed",
    retryIds: retry
      ? required
          .map((r) => r.id)
          .sort()
          .join(",")
      : undefined,
    total: required.length,
    found,
    bonus: guessed.size - found,
    revealed: assisted.size,
    bonusRevealed: regions.filter(
      (region) => region.optional && assisted.has(region.id),
    ).length,
    elapsedMs,
  };
}

function validRun(value: unknown): value is Run {
  if (!value || typeof value !== "object") return false;
  const run = value as Run;
  return (
    typeof run.id === "string" &&
    !!run.id &&
    Number.isSafeInteger(run.finishedAt) &&
    run.finishedAt > 0 &&
    Number.isFinite(new Date(run.finishedAt).getTime()) &&
    (GAME_MODES.some((mode) => mode.id === run.modeId) ||
      cardModes.some((mode) => mode.id === run.modeId)) &&
    ["timed", "practice", "retry"].includes(run.kind) &&
    (run.kind !== "retry" || typeof run.retryIds === "string") &&
    (run.kind === "timed"
      ? run.elapsedMs !== null &&
        Number.isFinite(run.elapsedMs) &&
        run.elapsedMs >= 0
      : run.elapsedMs === null) &&
    [run.total, run.found, run.bonus, run.revealed].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    ) &&
    (run.bonusRevealed === undefined ||
      (Number.isSafeInteger(run.bonusRevealed) &&
        run.bonusRevealed >= 0 &&
        run.bonusRevealed <= run.revealed)) &&
    run.total > 0 &&
    run.found <= run.total
  );
}

// A missing or damaged history is recoverable. A blocked store is different:
// callers should keep this tab's results in memory and tell the player.
export function readRuns(): Run[] | null {
  let raw: string | null;
  try {
    raw = localStorage.getItem(historyKey);
  } catch {
    return null;
  }
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    const ids = new Set<string>();
    return data
      .filter((run) => {
        if (!validRun(run) || ids.has(run.id)) return false;
        ids.add(run.id);
        return true;
      })
      .slice(0, historyLimit);
  } catch {
    return [];
  }
}

export function writeRuns(runs: Run[]) {
  try {
    if (runs.length) localStorage.setItem(historyKey, JSON.stringify(runs));
    else localStorage.removeItem(historyKey);
    return true;
  } catch {
    return false;
  }
}

export function compareRun(run: Run, older: Run[]) {
  const comparable = older.filter(
    (r) =>
      r.modeId === run.modeId &&
      r.kind === run.kind &&
      r.total === run.total &&
      r.retryIds === run.retryIds,
  );
  const best = comparable.reduce<Run | undefined>((leader, r) => {
    if (!leader || r.found > leader.found) return r;
    if (
      r.found === leader.found &&
      r.found === r.total &&
      (r.elapsedMs ?? Infinity) < (leader.elapsedMs ?? Infinity)
    )
      return r;
    return leader;
  }, undefined);
  return { previous: comparable[0], best };
}
