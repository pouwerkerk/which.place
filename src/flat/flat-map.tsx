import { memo, useEffect, useRef, useState } from "react";
import Map from "ol/Map";
import type MapBrowserEvent from "ol/MapBrowserEvent";
import View from "ol/View";
import { defaults } from "ol/interaction/defaults";
import PinchZoom from "ol/interaction/PinchZoom";
import VectorLayer from "ol/layer/Vector";
import VectorSource from "ol/source/Vector";
import { unByKey } from "ol/Observable";
import MapControls from "../components/map-controls";
import { playArea } from "../globe/play-area";
import type { GameRegion, MapProps } from "../types";
import { afterPaint } from "../utils/after-paint";
import { duration, flatGestures, frame, regionalPan } from "./camera";
import { surface } from "./surface";
import { gameFeatures, gameStyles } from "./layers";

class ImmediatePinchZoom extends PinchZoom {
  protected override handleDownEvent(event: MapBrowserEvent) {
    if (!super.handleDownEvent(event)) return false;
    // OpenLayers measures finger spacing on its first drag sample. Seed
    // that measurement on contact so even the first movement changes scale.
    super.handleDragEvent(event);
    return true;
  }
}

function FlatMap({
  projection,
  mode,
  areaRegions,
  regions,
  onDrawn,
  focus,
  guessed,
  assisted,
  onFocus,
  onReveal,
}: MapProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<Map>();
  const terrain = useRef<ReturnType<typeof surface>>();
  const [error, setError] = useState(false);
  const [places] = useState(
    () =>
      new VectorLayer({
        declutter: true,
        // Rebuild clipped paths as the viewport expands, including mid-pinch.
        updateWhileInteracting: true,
        updateWhileAnimating: true,
      }),
  );
  const [active, setActive] = useState<GameRegion | null>(null);
  const zoomTarget = useRef<number>();

  useEffect(() => {
    const instance = new Map({
      target: container.current!,
      controls: [],
      interactions: defaults({
        altShiftDragRotate: false,
        pinchRotate: false,
        pinchZoom: false,
        shiftDragZoom: false,
        doubleClickZoom: false,
        zoomDuration: duration(220),
      }).extend([new ImmediatePinchZoom({ duration: duration(220) })]),
      layers: [places],
      view: new View({
        enableRotation: false,
        maxZoom: 10,
        showFullExtent: true,
        smoothResolutionConstraint: false,
      }),
    });
    map.current = instance;
    const disposeGestures = flatGestures(instance);
    terrain.current = surface(container.current!, instance, projection, () =>
      setError(true),
    );
    return () => {
      disposeGestures();
      terrain.current?.dispose();
      instance.dispose();
      map.current = undefined;
    };
  }, [places, projection]);

  useEffect(() => {
    places.setSource(new VectorSource({ features: gameFeatures(regions) }));
  }, [places, regions]);

  useEffect(() => {
    if (regions.length) return afterPaint(() => onDrawn(regions));
  }, [regions, onDrawn]);

  useEffect(() => {
    places.setStyle(gameStyles(guessed, assisted, active));
  }, [places, guessed, assisted, active]);

  useEffect(() => {
    const instance = map.current!;
    const area = areaRegions && playArea(areaRegions);
    terrain.current?.setArea(area, mode.initialView.lng);
    if (area) return regionalPan(instance, area);
  }, [areaRegions, mode]);

  useEffect(() => {
    const instance = map.current!;
    frame(instance, mode, focus.region, !!instance.getView().getCenter());
    setActive(focus.region);
    const timer = window.setTimeout(() => setActive(null), 2400);
    // A touch keyboard changes only the viewport height. Keep the player's
    // location and zoom when they focus the answer field.
    let width = instance.getSize()?.[0];
    const resize = instance.on("change:size", () => {
      const next = instance.getSize()?.[0];
      if (next && next !== width) frame(instance, mode, focus.region, false);
      width = next;
    });
    return () => {
      unByKey(resize);
      clearTimeout(timer);
    };
  }, [mode, focus]);

  useEffect(() => {
    const instance = map.current!;
    const at = (pixel: number[]) =>
      instance.forEachFeatureAtPixel<GameRegion>(
        pixel,
        (feature) => feature.get("region"),
        { layerFilter: (layer) => layer === places, hitTolerance: 3 },
      );
    const click = instance.on("click", ({ pixel, originalEvent }) => {
      const region = at(pixel);
      if (region)
        (originalEvent.ctrlKey || originalEvent.metaKey ? onReveal : onFocus)(
          region,
        );
    });
    const hover = instance.on("pointermove", ({ pixel, dragging }) => {
      viewport.style.cursor = dragging
        ? "grabbing"
        : at(pixel)
          ? "pointer"
          : "grab";
    });
    const reveal = (event: MouseEvent) => {
      event.preventDefault();
      const region = at(instance.getEventPixel(event));
      if (region) onReveal(region);
    };
    const viewport = instance.getViewport()!;
    viewport.addEventListener("contextmenu", reveal);
    return () => {
      unByKey([click, hover]);
      viewport.removeEventListener("contextmenu", reveal);
    };
  }, [onReveal, onFocus, places]);

  function zoom(factor: number) {
    const view = map.current!.getView();
    const next = view.getConstrainedZoom(
      (zoomTarget.current ?? view.getZoom()!) - Math.log2(factor),
    );
    view.cancelAnimations();
    zoomTarget.current = next;
    view.animate({ zoom: next, duration: duration(240) }, () => {
      if (zoomTarget.current === next) zoomTarget.current = undefined;
    });
  }

  return (
    <>
      <div
        className="flat-map"
        ref={container}
        aria-label="Flat map"
        role="region"
      />
      {error && (
        <p className="map-error">
          Terrain unavailable. You can still play using the borders.
        </p>
      )}
      <MapControls reset={() => onFocus(null)} zoom={zoom} />
    </>
  );
}

export default memo(FlatMap);
