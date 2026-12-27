import { useEffect, useRef } from "react";
import type { MapView } from "../types";
import type { Run } from "./run-history";

declare const __POSTHOG__: {
  token: string;
  region: "us" | "eu";
  origin: string;
} | null;

// The old opt-in only linked events within a round, not across a day.
const consentKey = "which.place.analytics.v2";
export const showAnalyticsSetting =
  import.meta.env.PROD &&
  !!__POSTHOG__ &&
  typeof window !== "undefined" &&
  location.origin === __POSTHOG__.origin &&
  location.protocol === "https:" &&
  typeof crypto.randomUUID === "function" &&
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
    return localStorage.getItem(consentKey) === "yes";
  } catch {
    return false;
  }
}

export function setAnalyticsEnabled(enabled: boolean) {
  if (!config) return false;
  try {
    if (enabled) localStorage.setItem(consentKey, "yes");
    else localStorage.removeItem(consentKey);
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

// Capture only explicitly named fields. Never pass a Run, guess, URL or saved ID.
function capture(
  roundId: string | undefined,
  game: Game,
  { event, ...metrics }: Event,
) {
  if (!config || !analyticsEnabled()) return;
  const body = JSON.stringify({
    api_key: config.token,
    // PostHog replaces this marker with a daily ID. Use round_id to match
    // starts and finishes even when a player starts several rounds in a day.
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
      round_id: roundId,
      game: game.game,
      region: game.region,
      style: game.style,
      kind: game.kind,
      ...metrics,
    },
  });
  void send(`https://${config.region}.i.posthog.com/i/v0/e/`, body);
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

let initialGameReady = false;

export function useRoundAnalytics(round: number, game: Game, ready: boolean) {
  const active = useRef<{
    round: number;
    game: Game;
    id: string | null;
    finished: boolean;
  } | null>(null);

  useEffect(() => {
    if (!config || !ready || initialGameReady) return;
    initialGameReady = true;
    if (!analyticsEnabled()) return;
    const [navigation] = performance.getEntriesByType("navigation");
    capture(undefined, game, {
      event: "game_ready",
      controls_ms: Math.round(performance.now()),
      ttfb_ms: navigation
        ? Math.round((navigation as PerformanceNavigationTiming).responseStart)
        : undefined,
    });
  }, [ready, game]);

  function start() {
    if (!config || active.current?.round === round) return;
    const id = analyticsEnabled() ? crypto.randomUUID() : null;
    active.current = { round, game, id, finished: false };
    if (id) capture(id, game, { event: "round_started" });
  }

  function finish(run: Run, completed: boolean) {
    const session = active.current;
    if (session?.round !== round || session.finished || !session.id) return;
    session.finished = true;
    capture(session.id, session.game, {
      event: "round_finished",
      completed,
      total: run.total,
      found: run.found,
      bonus: run.bonus,
      revealed: run.revealed,
      elapsed_ms: run.elapsedMs,
    });
  }

  function retry() {
    const session = active.current;
    if (session?.round !== round || !session.finished || !session.id) return;
    capture(session.id, session.game, { event: "retry_requested" });
    session.id = null;
  }

  return { start, finish, retry };
}
