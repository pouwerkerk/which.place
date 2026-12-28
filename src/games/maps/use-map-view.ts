import { useCallback, useState } from "react";
import type { GameRegion, MapView } from "../../types";

const viewKey = "which.place.mapView";

function savedView(): MapView {
  try {
    return localStorage.getItem(viewKey) === "flat" ? "flat" : "globe";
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
  initial: MapView | undefined,
  regions: GameRegion[],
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
  const [view, setView] = useState(() => initial ?? savedView());
  function changeView(next: MapView) {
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
