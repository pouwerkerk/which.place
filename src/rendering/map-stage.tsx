import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import MapBoundary from "./globe/map-boundary";
import type { GameRegion, MapProps, MapView, Projection } from "../types";

const Globe = lazy(() => import("./globe/earth"));
const Flat = lazy(() => import("./flat/flat-map"));

type Props = Omit<MapProps, "projection" | "active"> & {
  view: MapView;
  changeView: (view: MapView) => void;
  onUnavailable: () => void;
};

type Stage =
  | { status: "showing"; current: MapView }
  | { status: "folding"; current: MapView; regions: GameRegion[] };

// Keep the outgoing renderer in place while its replacement loads. Only
// during the fold do both cameras need to exist at once.
export default function MapStage({
  view,
  changeView,
  onUnavailable,
  onDrawn,
  ...props
}: Props) {
  const [display, setDisplay] = useState<Stage>({
    status: "showing",
    current: view,
  });
  const { current } = display;
  const stage = useRef<HTMLDivElement>(null);
  const projection = useRef<Projection>({});
  const switching = current !== view;
  const active = useHighlight(props);
  const drawn = useCallback(
    (regions: GameRegion[]) => {
      if (switching) setDisplay({ status: "folding", current, regions });
      else onDrawn(regions);
    },
    [switching, current, onDrawn],
  );

  useEffect(() => {
    if (
      !switching ||
      display.status !== "folding" ||
      display.regions !== props.regions
    )
      return;
    const { sphere, bend } = projection.current;
    const finish = () => {
      setDisplay({ status: "showing", current: view });
      onDrawn(display.regions);
    };
    if (
      !sphere ||
      !bend ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      finish();
      return;
    }
    return bend(view, sphere(), stage.current!, finish);
  }, [switching, display, props.regions, view, onDrawn]);

  return (
    <div
      className="map-stage"
      ref={stage}
      data-from={switching ? current : undefined}
    >
      {(["globe", "flat"] as const).map((kind) => {
        if (view !== kind && current !== kind) return null;
        const Renderer = kind === "flat" ? Flat : Globe;
        return (
          <MapBoundary
            key={kind}
            view={kind}
            changeView={changeView}
            onUnavailable={() => {
              setDisplay({ status: "showing", current: view });
              onUnavailable();
            }}
          >
            <Suspense fallback={null}>
              <Renderer
                {...props}
                active={active}
                projection={projection.current}
                onDrawn={kind === view ? drawn : ignore}
              />
            </Suspense>
          </MapBoundary>
        );
      })}
    </div>
  );
}

// Keep a clue visible while the player thinks. Revisiting an answered
// place only flashes it briefly, without moving the camera again on expiry.
function useHighlight({
  focus,
  guessed,
  assisted,
}: Pick<MapProps, "focus" | "guessed" | "assisted">) {
  const [expired, setExpired] = useState<MapProps["focus"]>();
  useEffect(() => {
    if (!focus.region) return;
    const timer = window.setTimeout(() => setExpired(focus), 2400);
    return () => window.clearTimeout(timer);
  }, [focus]);
  const region = focus.region;
  if (!region || expired !== focus) return region;
  return guessed.has(region.id) || assisted.has(region.id) ? null : region;
}

function ignore() {}
