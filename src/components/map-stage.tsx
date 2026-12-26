import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import MapBoundary from "../globe/map-boundary";
import type { GameRegion, MapProps, MapView, Projection } from "../types";

const Globe = lazy(() => import("../globe/earth"));
const Flat = lazy(() => import("../flat/flat-map"));

type Props = Omit<MapProps, "projection"> & {
  view: MapView;
  changeView: (view: MapView) => void;
  onUnavailable: () => void;
};

// Keep the outgoing renderer in place while its replacement loads. Only
// during the fold do both cameras need to exist at once.
export default function MapStage({
  view,
  changeView,
  onUnavailable,
  onDrawn,
  ...props
}: Props) {
  const [current, setCurrent] = useState(view);
  const [ready, setReady] = useState<GameRegion[] | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const projection = useRef<Projection>({});
  const switching = current !== view;
  const drawn = useCallback(
    (regions: GameRegion[]) => {
      if (switching) setReady(regions);
      else onDrawn(regions);
    },
    [switching, onDrawn],
  );

  useEffect(() => {
    if (!switching || !ready) return;
    const { sphere, bend } = projection.current;
    const finish = () => {
      setCurrent(view);
      setReady(null);
      onDrawn(ready);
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
  }, [switching, ready, view, onDrawn]);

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
              setCurrent(view);
              setReady(null);
              onUnavailable();
            }}
          >
            <Suspense fallback={null}>
              <Renderer
                {...props}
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

function ignore() {}
