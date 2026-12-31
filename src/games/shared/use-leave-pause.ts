import { useCallback, useEffect, useState } from "react";
import type { Phase } from "./round";

const key = "which.place.pauseOnLeave";
// Remembers a choice the browser would not save, across rounds in this tab.
let unsaved: boolean | undefined;

function savedChoice() {
  if (unsaved !== undefined) return unsaved;
  try {
    return localStorage.getItem(key) !== "off";
  } catch {
    return true;
  }
}

const dialogOpen = () => !!document.querySelector("dialog[open]");

// Pause a running round when its tab is hidden or its window loses focus.
// The notice waits for any open dialog, so a pending choice stays on top.
export function useLeavePause(status: Phase["status"], pause: () => void) {
  const [enabled, setEnabled] = useState(savedChoice);
  const [notice, setNotice] = useState<"none" | "waiting" | "shown">("none");
  const running = status === "running";
  const waiting = status === "paused" && notice === "waiting";

  useEffect(() => {
    if (!running || !enabled) return;
    function leave() {
      pause();
      setNotice(dialogOpen() ? "waiting" : "shown");
    }
    function hide() {
      if (document.hidden) leave();
    }
    window.addEventListener("blur", leave);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("blur", leave);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [running, enabled, pause]);

  useEffect(() => {
    if (!waiting) return;
    let timer = 0;
    // One dialog can hand over to another, such as Reset to its confirmation.
    const observer = new MutationObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!dialogOpen()) setNotice("shown");
      });
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributeFilter: ["open"],
    });
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [waiting]);

  function change(next: boolean) {
    setEnabled(next);
    try {
      localStorage.setItem(key, next ? "on" : "off");
      unsaved = undefined;
    } catch {
      unsaved = next;
    }
  }

  return {
    away: status === "paused" && notice === "shown",
    clear: useCallback(() => setNotice("none"), []),
    setting: { enabled, change },
  };
}
export type LeaveSetting = ReturnType<typeof useLeavePause>["setting"];
