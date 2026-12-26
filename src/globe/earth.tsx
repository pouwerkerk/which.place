import { LocateFixed, Minus, Plus } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Globe, { GlobeMethods } from "react-globe.gl";
import type { PerspectiveCamera } from "three";
import type { GameRegion, View } from "../types";
import { afterPaint } from "../utils/after-paint";
import { attachTerrain, createTerrain } from "./terrain";
import { useCamera } from "./use-camera";
import { playArea } from "./play-area";
import { focusView } from "./focus";
import {
  attachBorders,
  CAP_ALTITUDE,
  CURVATURE,
  markerRadiusDegrees,
} from "./borders";

type EarthProps = {
  home: View;
  areaRegions: GameRegion[] | null;
  regions: GameRegion[];
  onDrawn: (regions: GameRegion[]) => void;
  guessed: Set<string>;
  assisted: Set<string>;
  focus: { region: GameRegion | null };
  onFocus: (region: GameRegion | null) => void;
  onReveal: (region: GameRegion) => void;
};

function Earth({
  home,
  areaRegions,
  regions,
  onDrawn,
  guessed,
  assisted,
  focus,
  onFocus,
  onReveal,
}: EarthProps) {
  const globe = useRef<GlobeMethods>();
  const wrapper = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [active, setActive] = useState<GameRegion | null>(null);
  const [mapError, setMapError] = useState(false);
  const [markerRadius, setMarkerRadius] = useState(0.34);
  const surface = useMemo(createTerrain, []);
  const terrain = useRef<ReturnType<typeof attachTerrain>>();
  const polygons = useMemo(() => regions.filter((r) => r.geometry), [regions]);
  const markers = useMemo(() => regions.filter((r) => r.marker), [regions]);

  const updateTiles = useCallback(() => {
    const g = globe.current;
    if (!g) return;
    const camera = g.camera() as PerspectiveCamera;
    const radius = g.getGlobeRadius();
    terrain.current?.update(camera, radius);
    if (markers.length && size.height)
      setMarkerRadius(markerRadiusDegrees(camera, radius, size.height));
  }, [markers.length, size.height]);

  useEffect(() => {
    const layer = attachTerrain(surface, () => setMapError(true));
    terrain.current = layer;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(wrapper.current!);
    return () => {
      observer.disconnect();
      layer.dispose();
      terrain.current = undefined;
    };
  }, [surface]);

  const ready = size.width > 0 && size.height > 0;
  // Practice may narrow the answers, but keeps the original play area.
  const area = useMemo(
    () => areaRegions && playArea(areaRegions),
    [areaRegions],
  );
  const { move, zoom, cancel } = useCamera(globe, ready ? area : null);
  useEffect(() => {
    terrain.current?.setArea(area, home.lng);
  }, [area, home]);
  useEffect(() => {
    if (ready && globe.current) return attachBorders(globe.current, polygons);
  }, [ready, polygons]);

  useEffect(() => {
    const g = globe.current;
    if (!ready || !g) return;
    const radius = g.getGlobeRadius();
    g.controls().minDistance = radius * 1.16;
    g.controls().maxDistance = radius * 4;
    const canvas = g.renderer().domElement;
    canvas.addEventListener("pointerdown", cancel);
    canvas.addEventListener("wheel", cancel, true);
    const camera = g.camera() as PerspectiveCamera;
    const view = focus.region
      ? focusView(focus.region, camera.fov, camera.aspect)
      : home;
    move(view);
    setActive(focus.region);
    const timer = window.setTimeout(() => setActive(null), 2400);
    return () => {
      clearTimeout(timer);
      canvas.removeEventListener("pointerdown", cancel);
      canvas.removeEventListener("wheel", cancel, true);
    };
  }, [home, focus, ready, move, cancel]);
  useEffect(updateTiles, [size, updateTiles]);

  useEffect(() => {
    // Globe applies polygon updates asynchronously. Keep the game locked
    // for the first paint, but allow dragging during the camera animation.
    if (ready && regions.length) return afterPaint(() => onDrawn(regions));
  }, [ready, regions, onDrawn]);

  function select(item: object, event: MouseEvent) {
    if (event.ctrlKey || event.metaKey || event.button === 2)
      onReveal(item as GameRegion);
    else onFocus(item as GameRegion);
  }

  function color(item: object) {
    const region = item as GameRegion;
    if (region === active) return "rgba(255,204,69,0.82)";
    if (assisted.has(region.id)) return "rgba(194,146,232,0.85)";
    if (guessed.has(region.id)) return "rgba(9,161,124,0.88)";
    return "rgba(255,248,203,0.035)";
  }

  function label(item: object) {
    const { id, name } = item as GameRegion;
    return guessed.has(id) || assisted.has(id) ? name : "";
  }

  return (
    <>
      <div
        className="globe-wrapper"
        ref={wrapper}
        onContextMenu={(e) => e.preventDefault()}
      >
        {ready && (
          <Globe
            ref={globe}
            width={size.width}
            height={size.height}
            animateIn={false}
            globeMaterial={surface.material}
            globeCurvatureResolution={1.5}
            backgroundColor="rgba(0,0,0,0)"
            atmosphereColor="#6bceef"
            atmosphereAltitude={0.115}
            onZoom={updateTiles}
            onGlobeReady={updateTiles}
            polygonsData={polygons}
            polygonGeoJsonGeometry="geometry"
            polygonCapCurvatureResolution={CURVATURE}
            polygonAltitude={CAP_ALTITUDE}
            polygonSideColor={() => ""}
            polygonsTransitionDuration={0}
            polygonCapColor={color}
            polygonLabel={label}
            onPolygonClick={select}
            onPolygonRightClick={select}
            pointsData={markers}
            pointLat={(r) => (r as GameRegion).marker!.lat}
            pointLng={(r) => (r as GameRegion).marker!.lng}
            pointRadius={markerRadius}
            pointAltitude={0.002}
            pointsTransitionDuration={0}
            pointColor={(item) =>
              label(item) || item === active ? color(item) : "#fff2c5"
            }
            pointLabel={label}
            onPointClick={select}
            onPointRightClick={select}
          />
        )}
        {mapError && (
          <p className="map-error">
            Terrain unavailable. You can still play using the borders.
          </p>
        )}
      </div>
      <div className="zoom-controls" role="group" aria-label="Map controls">
        <button
          aria-label="Reset view"
          title="Reset view"
          onClick={() => onFocus(null)}
        >
          <LocateFixed size={19} />
        </button>
        <i />
        <button
          aria-label="Zoom out"
          title="Zoom out"
          onClick={() => zoom(1 / 0.65)}
        >
          <Minus size={19} />
        </button>
        <button aria-label="Zoom in" title="Zoom in" onClick={() => zoom(0.65)}>
          <Plus size={19} />
        </button>
      </div>
    </>
  );
}

export default memo(Earth);
