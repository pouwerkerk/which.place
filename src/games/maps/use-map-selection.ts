import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { GameProps } from "../../navigation/shell";
import type { MapRoute } from "../../navigation/site";
import { afterPaint } from "../../rendering/after-paint";
import type { GameMode, GameRegion } from "../../types";

export type Selection = { mode: GameMode; practice: boolean };
type ActiveMap = Selection & { all: GameRegion[] };
type MapRequest = Selection & { source: "picker" | "route" };
type Load =
  { status: "idle" } | { status: "loading" | "failed"; request: MapRequest };

async function atlasFor(mode: GameMode, active: ActiveMap) {
  // World and its continents share one atlas, including polygon identities.
  if (active.all.length && mode.loadData === active.mode.loadData)
    return active.all;
  const regions = await mode.loadData();
  return regions.sort((a, b) => a.name.localeCompare(b.name));
}

export function useMapSelection(
  { route, navigate }: Pick<GameProps, "navigate"> & { route: MapRoute },
  initialPractice: boolean,
  resetRound: () => void,
) {
  const [active, setActive] = useState<ActiveMap>({
    mode: route.mode,
    practice: initialPractice,
    all: [],
  });
  const [load, setLoad] = useState<Load>({
    status: "loading",
    request: { mode: route.mode, practice: initialPractice, source: "route" },
  });
  const { mode, practice, all } = active;
  const regions = useMemo(
    () =>
      mode.continent ? all.filter((r) => r.continent === mode.continent) : all,
    [all, mode],
  );

  // A change to the round or its callbacks must not restart a pending import.
  const callbacks = useRef({ resetRound, navigate });
  useLayoutEffect(() => {
    callbacks.current = { resetRound, navigate };
  });

  // Back, Forward and footer links have already moved the address. Returning
  // to the active map while a different one loads just cancels the switch.
  const previous = useRef(route.mode);
  useLayoutEffect(() => {
    if (previous.current === route.mode) return;
    previous.current = route.mode;
    if (route.mode === mode && all.length) {
      if (load.status !== "idle") setLoad({ status: "idle" });
      return;
    }
    setLoad({
      status: "loading",
      request: { mode: route.mode, practice, source: "route" },
    });
  }, [route.mode, mode, all, practice, load.status]);

  // Cancel before the next paint, even if the import has already started.
  useLayoutEffect(() => {
    if (load.status !== "loading") return;
    const { request } = load;
    let cancelled = false;
    const cancel = afterPaint(async () => {
      let data: GameRegion[];
      try {
        data = await atlasFor(request.mode, active);
      } catch {
        if (!cancelled) setLoad({ status: "failed", request });
        return;
      }
      if (cancelled) return;
      setActive({ mode: request.mode, practice: request.practice, all: data });
      setLoad({ status: "idle" });
      callbacks.current.resetRound();
      if (request.source === "picker" && request.mode !== route.mode)
        callbacks.current.navigate({ game: "maps", mode: request.mode });
    });
    return () => {
      cancelled = true;
      cancel();
    };
  }, [load, active, route.mode]);

  return {
    mode,
    practice,
    all,
    regions,
    selected: load.status === "loading" ? load.request.mode : mode,
    loading: load.status === "loading",
    select: (next: Selection) =>
      setLoad({ status: "loading", request: { ...next, source: "picker" } }),
    startPractice: () => setActive({ ...active, practice: true }),
    failure:
      load.status === "failed"
        ? {
            label: load.request.mode.label,
            retry: () => setLoad({ status: "loading", request: load.request }),
            dismiss: all.length ? () => setLoad({ status: "idle" }) : undefined,
          }
        : null,
  };
}
