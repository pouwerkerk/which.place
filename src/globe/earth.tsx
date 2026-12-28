import MapControls from "../components/map-controls";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Globe, { type GlobeMethods } from "react-globe.gl";
import type { PerspectiveCamera } from "three";
import type { GameRegion, MapProps } from "../types";
import { afterPaint } from "../utils/after-paint";
import { mapGestures } from "../utils/map-gestures";
import { attachTerrain, createTerrain } from "./terrain";
import { stopRotation, useCamera } from "./use-camera";
import { playArea } from "./play-area";
import { focusView } from "./focus";
import {
  attachBorders,
  CAP_ALTITUDE,
  CURVATURE,
  markerRadiusDegrees,
} from "./borders";

function Earth({
  projection,
  mode: { initialView: home },
  areaRegions,
  regions,
  onDrawn,
  guessed,
  assisted,
  focus,
  onFocus,
  onReveal,
}: MapProps) {
  const globe = useRef<GlobeMethods>();
  const [entering] = useState(() => !projection.bend);
  const wrapper = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [active, setActive] = useState<GameRegion | null>(null);
  const [mapError, setMapError] = useState(false);
  const [markerRadius, setMarkerRadius] = useState(0.34);
  const surface = useMemo(() => createTerrain(), []);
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
    const api = globe.current;
    if (!ready || !api) return;
    projection.sphere = () => {
      cancel();
      const rect = wrapper.current!.getBoundingClientRect();
      const camera = api.camera() as PerspectiveCamera;
      return {
        ...api.pointOfView(),
        focal: rect.height / (2 * Math.tan((camera.fov * Math.PI) / 360)),
        centerY: rect.top + rect.height / 2,
      };
    };
    return () => {
      delete projection.sphere;
    };
  }, [ready, projection, cancel]);
  useEffect(() => {
    if (ready && globe.current) return attachBorders(globe.current, polygons);
  }, [ready, polygons]);

  useEffect(() => {
    const g = globe.current;
    if (!ready || !g) return;
    const radius = g.getGlobeRadius();
    const controls = g.controls();
    controls.minDistance = radius * 1.16;
    controls.maxDistance = radius * 4;
    // globe.gl's near plane (0.05) loses depth precision between the terrain
    // and polygon caps at full zoom-out. Even at the closest zoom, the
    // atmosphere is (1.16 - 1.115) radii away.
    const camera = g.camera() as PerspectiveCamera;
    camera.near = radius * 0.04;
    camera.updateProjectionMatrix();
    const canvas = g.renderer().domElement;
    const interrupt = () => {
      cancel();
      stopRotation(g);
    };
    canvas.addEventListener("pointerdown", interrupt, true);
    canvas.addEventListener("wheel", cancel, true);
    const dispose = mapGestures(canvas, {
      start() {
        interrupt();
        controls.dispatchEvent({ type: "start" });
      },
      pan(dx, dy) {
        // Use the same altitude and edge resistance as a pointer drag.
        const { lat, lng } = g.pointOfView();
        const degrees = (360 * controls.rotateSpeed) / canvas.clientHeight;
        g.pointOfView({
          lat: Math.max(-89.99, Math.min(89.99, lat - dy * degrees)),
          lng: lng + dx * degrees,
        });
      },
      pinch(factor) {
        const altitude = g.pointOfView().altitude / factor;
        g.pointOfView({ altitude: Math.max(0.16, Math.min(3, altitude)) });
      },
      end: () => controls.dispatchEvent({ type: "end" }),
    });
    return () => {
      dispose();
      canvas.removeEventListener("pointerdown", interrupt, true);
      canvas.removeEventListener("wheel", cancel, true);
    };
  }, [ready, cancel]);

  useEffect(() => {
    const g = globe.current;
    if (!ready || !g) return;
    const camera = g.camera() as PerspectiveCamera;
    const view = focus.region
      ? focusView(focus.region, camera.fov, camera.aspect)
      : home;
    if (wrapper.current?.closest("[data-from=flat]")) g.pointOfView(view);
    else move(view);
    setActive(focus.region);
    const timer = window.setTimeout(() => setActive(null), 2400);
    return () => clearTimeout(timer);
  }, [home, focus, ready, move]);
  useEffect(updateTiles, [size, updateTiles]);

  useEffect(() => {
    // Globe applies polygon updates asynchronously. Keep the game locked
    // for the first paint, but allow dragging during the camera animation.
    if (ready && regions.length) return afterPaint(() => onDrawn(regions));
  }, [ready, regions, onDrawn]);

  function select(item: object, event: MouseEvent) {
    if (event.defaultPrevented) return;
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
        style={entering ? undefined : { animation: "none" }}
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
      <MapControls reset={() => onFocus(null)} zoom={zoom} />
    </>
  );
}

export default memo(Earth);
