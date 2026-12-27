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
        Usage analytics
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
          ? `Analytics is off because your browser sends ${sharingBlockedBy}.`
          : "We use page views, load times and round results to improve the game. PostHog uses your IP address and browser details to count daily visitors without cookies. Guesses stay on this device."}
      </div>
      {failed && (
        <div role="status" className="mt-2 text-xs">
          Couldn’t save your choice. Sharing is off in this tab.
        </div>
      )}
    </div>
  );
}
