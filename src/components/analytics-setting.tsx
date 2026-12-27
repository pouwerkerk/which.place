import { useEffect, useState } from "react";
import {
  analyticsEnabled,
  setAnalyticsEnabled,
  sharingBlockedBy,
} from "../utils/analytics";

export default function AnalyticsSetting() {
  const [enabled, setEnabled] = useState(analyticsEnabled);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (sharingBlockedBy) return;
    const sync = () => setEnabled(analyticsEnabled());
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  return (
    <div className="mt-2 border-t border-white/15 px-3 pt-3">
      <label className="flex min-h-9 items-center justify-between gap-2 text-sm font-bold has-enabled:cursor-pointer">
        Share game stats
        <input
          type="checkbox"
          className="size-4 accent-[var(--mint)]"
          aria-describedby="analytics-info"
          disabled={!!sharingBlockedBy}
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
        {sharingBlockedBy
          ? `Sharing is off because your browser sends ${sharingBlockedBy}. No game stats are sent.`
          : "Share load times, game modes, scores and retries with PostHog. It uses your IP address and browser details to count players with a daily ID. Guesses stay on this device. Turn sharing off anytime."}
      </div>
      {failed && (
        <div role="status" className="mt-2 text-xs">
          Couldn’t save your choice. Sharing is off in this tab.
        </div>
      )}
    </div>
  );
}
