import { useId, useSyncExternalStore } from "react";
import { analyticsPreference, setAnalyticsEnabled } from "./analytics";
import { sharingBlockedBy } from "./privacy-signals";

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

const messages = {
  on: "",
  off: "",
  blocked: "",
  "tab-only":
    "Analytics is off in this tab only. We couldn’t save your choice for other tabs.",
  "page-only":
    "Analytics is off for now. We couldn’t save your choice, so reloading may turn it back on.",
  "enable-failed": "We couldn’t turn analytics back on. It’s still off.",
  unreadable: "Analytics is off because we can’t read your saved choice.",
};

export default function AnalyticsSetting() {
  const info = useId();
  const preference = useSyncExternalStore(subscribe, analyticsPreference);
  const message = messages[preference];
  return (
    <div className="mt-2 border-t border-white/15 px-3 pt-3">
      <label className="flex min-h-9 items-center justify-between gap-2 text-sm font-bold has-enabled:cursor-pointer">
        Usage analytics
        <input
          type="checkbox"
          className="size-4 accent-[var(--accent)]"
          aria-describedby={message ? `${info} ${info}-status` : info}
          disabled={!!sharingBlockedBy || preference === "unreadable"}
          checked={preference === "on"}
          onChange={(event) => {
            setAnalyticsEnabled(event.currentTarget.checked);
            window.dispatchEvent(new Event(changed));
          }}
        />
      </label>
      <div id={info} className="text-xs leading-relaxed text-[var(--muted)]">
        {sharingBlockedBy
          ? `PostHog reports are off because your browser sends ${sharingBlockedBy}.`
          : "We use visits, load times and round results to improve the game. PostHog uses your IP address and browser details to count daily visitors without cookies. Your guesses stay on this device."}
      </div>
      {message && (
        <div id={`${info}-status`} role="status" className="mt-2 text-xs">
          {message}
        </div>
      )}
    </div>
  );
}
