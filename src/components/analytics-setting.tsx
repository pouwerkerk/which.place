import { useEffect, useState } from "react";
import { analyticsEnabled, setAnalyticsEnabled } from "../utils/analytics";

export default function AnalyticsSetting() {
  const [enabled, setEnabled] = useState(analyticsEnabled);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const sync = () => setEnabled(analyticsEnabled());
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  return (
    <div className="mt-2 border-t border-white/15 px-3 pt-3">
      <label className="flex min-h-9 cursor-pointer items-center justify-between gap-2 text-sm font-bold">
        Share game stats
        <input
          type="checkbox"
          className="size-4 accent-[var(--mint)]"
          aria-describedby="analytics-info"
          checked={enabled}
          onChange={(event) => {
            const saved = setAnalyticsEnabled(event.currentTarget.checked);
            setFailed(!saved);
            setEnabled(analyticsEnabled());
          }}
        />
      </label>
      <div
        id="analytics-info"
        className="text-xs leading-relaxed text-[var(--muted)]"
      >
        Share load times, game modes, scores and retries with PostHog. It uses
        your IP address and browser details to count players with a daily ID.
        Guesses stay on this device. Turn sharing off anytime.
      </div>
      {failed && (
        <div role="status" className="mt-2 text-xs">
          Couldn’t save your choice. Sharing is off in this tab.
        </div>
      )}
    </div>
  );
}
