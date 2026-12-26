import { useEffect, useState } from "react";
import {
  historyKey,
  historyLimit,
  readRuns,
  writeRuns,
  type Run,
} from "./run-history";

export function useRunHistory() {
  const [runs, setRuns] = useState(() => readRuns() ?? []);
  const [temporary, setTemporary] = useState(false);

  useEffect(() => {
    if (temporary) return;
    function sync(event: StorageEvent) {
      if (event.key !== historyKey && event.key !== null) return;
      const latest = readRuns();
      if (latest !== null) setRuns(latest);
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [temporary]);

  function record(run: Run) {
    // Once a write fails, keep this tab separate. A later write of stale
    // history could restore results cleared in a different tab.
    const latest = temporary ? null : readRuns();
    const next = [
      run,
      ...(latest ?? runs).filter((r) => r.id !== run.id),
    ].slice(0, historyLimit);
    setRuns(next);
    setTemporary(latest === null || !writeRuns(next));
  }

  function clear() {
    const cleared = writeRuns([]);
    if (!cleared && (!temporary || readRuns()?.length)) return false;
    setRuns([]);
    setTemporary(!cleared);
    return true;
  }

  return { runs, temporary, record, clear };
}
