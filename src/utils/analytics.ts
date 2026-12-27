import { useEffect, useRef } from "react";
import type { MapView } from "../types";
import type { Run } from "./run-history";

declare const __POSTHOG__: {
  token: string;
  region: "us" | "eu";
  origin: string;
} | null;

const preferenceKey = "which.place.analytics";
export const showAnalyticsSetting =
  import.meta.env.PROD &&
  !!__POSTHOG__ &&
  typeof window !== "undefined" &&
  location.origin === __POSTHOG__.origin &&
  location.protocol === "https:" &&
  new URLSearchParams(location.search).get("debug") !== "true";

function privacySignals() {
  const signals = [];
  if (navigator.doNotTrack === "1") signals.push("Do Not Track");
  if ("globalPrivacyControl" in navigator && navigator.globalPrivacyControl)
    signals.push("Global Privacy Control");
  return signals.join(" and ");
}

export const sharingBlockedBy = showAnalyticsSetting ? privacySignals() : "";
const config = showAnalyticsSetting && !sharingBlockedBy ? __POSTHOG__ : null;
let storageBlocked = false;

export function analyticsEnabled() {
  if (!config || storageBlocked) return false;
  try {
    return localStorage.getItem(preferenceKey) !== "off";
  } catch {
    return false;
  }
}

export function setAnalyticsEnabled(enabled: boolean) {
  if (!config) return false;
  try {
    if (enabled) localStorage.removeItem(preferenceKey);
    else localStorage.setItem(preferenceKey, "off");
    storageBlocked = false;
    return true;
  } catch {
    storageBlocked = true;
    return false;
  }
}

type Game = {
  region: string;
  kind: Run["kind"];
} & (
  { game: "map"; style: MapView } | { game: "flags"; style: "Match" | "Type" }
);

type Event =
  | { event: "$pageview"; $pathname: string; $current_url: string }
  | { event: "game_ready"; controls_ms: number; ttfb_ms?: number }
  | { event: "round_started" | "retry_requested" }
  | {
      event: "round_finished";
      completed: boolean;
      total: number;
      found: number;
      bonus: number;
      revealed: number;
      elapsed_ms: number | null;
    };

// All five events share one policy. Never forward a Run, guess or raw URL.
function capture(
  game: Game | Pick<Game, "game">,
  { event, ...metrics }: Event,
) {
  if (!config || !analyticsEnabled()) return false;
  const body = JSON.stringify({
    api_key: config.token,
    // PostHog replaces this marker with a daily ID.
    distinct_id: "$posthog_cookieless",
    event,
    timestamp: new Date().toISOString(),
    properties: {
      $cookieless_mode: true,
      $host: location.host,
      $raw_user_agent: navigator.userAgent,
      $process_person_profile: false,
      $geoip_disable: true,
      app: "which.place",
      game: game.game,
      ...("region" in game && {
        region: game.region,
        style: game.style,
        kind: game.kind,
      }),
      ...metrics,
    },
  });
  void send(`https://${config.region}.i.posthog.com/i/v0/e/`, body);
  return true;
}

export function capturePageView(game: Game["game"]) {
  if (!config) return;
  // Only the two public routes, even if the visitor arrived via a private link.
  const path = game === "flags" ? "/#flags" : "/";
  capture(
    { game },
    { event: "$pageview", $pathname: path, $current_url: config.origin + path },
  );
}

async function send(endpoint: string, body: string) {
  try {
    await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      keepalive: true,
    });
  } catch {
    // Best effort. Never delay play or queue a failed event for a later visit.
  }
}

const roundedMs = (ms: number, step: number) => Math.round(ms / step) * step;
let initialGameReady = false;

export function useRoundAnalytics(round: number, game: Game, ready: boolean) {
  const active = useRef<{
    round: number;
    game: Game;
    state: "started" | "finished" | "closed";
  } | null>(null);

  useEffect(() => {
    if (!config || !ready || initialGameReady) return;
    initialGameReady = true;
    const [navigation] = performance.getEntriesByType(
      "navigation",
    ) as PerformanceNavigationTiming[];
    capture(game, {
      event: "game_ready",
      controls_ms: roundedMs(performance.now(), 100),
      ttfb_ms: navigation ? roundedMs(navigation.responseStart, 100) : undefined,
    });
  }, [ready, game]);

  function start() {
    if (!config || active.current?.round === round) return;
    const reported = capture(game, { event: "round_started" });
    active.current = { round, game, state: reported ? "started" : "closed" };
  }

  function finish(run: Run, completed: boolean) {
    const session = active.current;
    if (session?.round !== round || session.state !== "started") return;
    const reported = capture(session.game, {
      event: "round_finished",
      completed,
      total: run.total,
      found: run.found,
      bonus: run.bonus,
      revealed: run.revealed,
      elapsed_ms: run.elapsedMs === null ? null : roundedMs(run.elapsedMs, 1000),
    });
    session.state = reported ? "finished" : "closed";
  }

  function retry() {
    const session = active.current;
    if (session?.round !== round || session.state !== "finished") return;
    capture(session.game, { event: "retry_requested" });
    session.state = "closed";
  }

  return { start, finish, retry };
}
