import { useEffect, useState } from "react";
import {
  historyKey,
  historyLimit,
  readRuns,
  writeRuns,
  type Run,
} from "./run-history";

export function useRunHistory() {
  const [{ runs, storage }, setHistory] = useState<{
    runs: Run[];
    storage: "synced" | "temporary";
  }>(() => ({ runs: readRuns() ?? [], storage: "synced" }));
  const temporary = storage === "temporary";

  useEffect(() => {
    if (temporary) return;
    function sync(event: StorageEvent) {
      if (event.key !== historyKey && event.key !== null) return;
      const latest = readRuns();
      if (latest !== null)
        setHistory((current) =>
          current.storage === "temporary"
            ? current
            : { runs: latest, storage: "synced" },
        );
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
    setHistory({
      runs: next,
      storage: latest !== null && writeRuns(next) ? "synced" : "temporary",
    });
  }

  function clear() {
    const cleared = writeRuns([]);
    if (!cleared && (!temporary || readRuns()?.length)) return false;
    setHistory({ runs: [], storage: cleared ? "synced" : "temporary" });
    return true;
  }

  return { runs, temporary, record, clear };
}
