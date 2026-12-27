import { useId, useState, useSyncExternalStore } from "react";
import { analyticsEnabled, setAnalyticsEnabled } from "../utils/analytics";
import { sharingBlockedBy } from "../utils/privacy-signals";

// The storage event only fires in other tabs.
const changed = "analytics-preference-change";
function subscribe(sync: () => void) {
  window.addEventListener("storage", sync);
  window.addEventListener(changed, sync);
  return () => {
    window.removeEventListener("storage", sync);
    window.removeEventListener(changed, sync);
  };
}

export default function AnalyticsSetting() {
  const info = useId();
  const enabled = useSyncExternalStore(subscribe, analyticsEnabled);
  const [failed, setFailed] = useState(false);
  return (
    <div className="mt-2 border-t border-white/15 px-3 pt-3">
      <label className="flex min-h-9 items-center justify-between gap-2 text-sm font-bold has-enabled:cursor-pointer">
        Usage analytics
        <input
          type="checkbox"
          className="size-4 accent-[var(--mint)]"
          aria-describedby={info}
          disabled={!!sharingBlockedBy}
          checked={enabled}
          onChange={(event) => {
            setFailed(!setAnalyticsEnabled(event.currentTarget.checked));
            window.dispatchEvent(new Event(changed));
          }}
        />
      </label>
      <div id={info} className="text-xs leading-relaxed text-[var(--muted)]">
        {sharingBlockedBy
          ? `Analytics is off because your browser sends ${sharingBlockedBy}.`
          : "We use visits, load times and round results to improve the game. PostHog uses your IP address and browser details to count daily visitors without cookies. Your guesses stay on this device."}
      </div>
      {failed && (
        <div role="status" className="mt-2 text-xs">
          Couldn’t save your choice. Sharing is off in this tab.
        </div>
      )}
    </div>
  );
}
