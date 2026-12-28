import { useCallback, useState } from "react";
import type { GameRegion, QuizView } from "../../types";

const viewKey = "which.place.mapView";

function savedView(): QuizView {
  try {
    const value = localStorage.getItem(viewKey);
    return value === "flat" || value === "list" ? value : "globe";
  } catch {
    return "globe";
  }
}

type Drawing =
  | { status: "drawing" | "unavailable" }
  | { status: "drawn"; regions: GameRegion[] };

// Each renderer acknowledges the exact set of regions it drew. A failed
// renderer leaves typing available, even when the player changes regions.
export function useMapView(
  initial: QuizView | undefined,
  regions: GameRegion[],
  listOnly = false,
) {
  const [drawing, setDrawing] = useState<Drawing>({ status: "drawing" });
  const onDrawn = useCallback(
    (regions: GameRegion[]) =>
      setDrawing((current) =>
        current.status === "drawn" && current.regions === regions
          ? current
          : { status: "drawn", regions },
      ),
    [],
  );
  const [preferred, setView] = useState(() => initial ?? savedView());
  const view = listOnly ? "list" : preferred;
  function changeView(next: QuizView) {
    if (view === next) return;
    setDrawing({ status: "drawing" });
    setView(next);
    try {
      localStorage.setItem(viewKey, next);
    } catch {
      // The setting still applies to this tab when storage is disabled.
    }
  }

  const drawingRegions =
    view !== "list" &&
    regions.length > 0 &&
    drawing.status !== "unavailable" &&
    (drawing.status !== "drawn" || drawing.regions !== regions);
  return {
    drawingRegions,
    view,
    changeView,
    onDrawn,
    onUnavailable: () => setDrawing({ status: "unavailable" }),
  };
}
