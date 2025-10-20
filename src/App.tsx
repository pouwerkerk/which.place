import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Globe, { GlobeMethods } from "react-globe.gl";
import type {
  Feature,
  FeatureCollection,
  GeoJsonProperties,
  MultiPolygon,
  Polygon,
} from "geojson";
import { feature as topoFeature } from "topojson-client";
import type { Topology } from "topojson-specification";
import "./App.css";

type SupportedGeometry = Polygon | MultiPolygon;

const EARTH_TEXTURE =
  "https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg";
const EARTH_BUMP =
  "https://unpkg.com/three-globe/example/img/earth-topology.png";
const STARFIELD =
  "https://unpkg.com/three-globe/example/img/night-sky.png";

type GameMode = {
  id: "usa-states" | "world-countries";
  label: string;
  instructions: string;
  initialView: { lat: number; lng: number; altitude: number };
  revealNoun: string;
  loadData: () => Promise<FeatureCollection<SupportedGeometry>>;
  aliasProvider?: (feature: Feature<SupportedGeometry>) => string[];
};

type GameRegion = {
  id: string;
  name: string;
  feature: Feature<SupportedGeometry, RegionProperties>;
  matchers: string[];
};

type RegionProperties = GeoJsonProperties & {
  __regionId: string;
  __displayName: string;
};

const STATE_ALIASES: Record<string, string[]> = {
  "District of Columbia": ["Washington DC", "Washington D.C.", "Washington, D.C."],
};

const loadUsStates = async (): Promise<FeatureCollection<SupportedGeometry>> => {
  const topoModule = await import("us-atlas/states-10m.json?json");
  const topology = topoModule.default as Topology;
  const collection = topoFeature(
    topology,
    (topology.objects as Record<string, unknown>)["states"] as any,
  ) as unknown as FeatureCollection<SupportedGeometry>;

  return {
    type: "FeatureCollection",
    features: collection.features.map((item) => ({
      ...item,
      properties: {
        ...(item.properties ?? {}),
      },
    })),
  };
};

const loadWorldCountries =
  async (): Promise<FeatureCollection<SupportedGeometry>> => {
    const topoModule = await import("world-atlas/countries-110m.json?json");
    const topology = topoModule.default as Topology;
    const collection = topoFeature(
      topology,
      (topology.objects as Record<string, unknown>)["countries"] as any,
    ) as unknown as FeatureCollection<SupportedGeometry>;

    return {
      type: "FeatureCollection",
      features: collection.features.map((item) => ({
        ...item,
        properties: {
          ...(item.properties ?? {}),
        },
      })),
    };
  };

const GAME_MODES: GameMode[] = [
  {
    id: "usa-states",
    label: "USA · 50 States",
    instructions: "Type each state name before time runs out.",
    initialView: { lat: 38, lng: -96, altitude: 2.8 },
    revealNoun: "states",
    loadData: loadUsStates,
    aliasProvider: (feature) => {
      const name = String(feature.properties?.name ?? "");
      return STATE_ALIASES[name] ?? [];
    },
  },
  {
    id: "world-countries",
    label: "World · Countries",
    instructions: "Name every country on the globe. Full names only!",
    initialView: { lat: 10, lng: 15, altitude: 2.9 },
    revealNoun: "countries",
    loadData: loadWorldCountries,
  },
];

const normalizeName = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

const secondsToClock = (seconds: number) => {
  const mins = Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0");
  const secs = (seconds % 60).toString().padStart(2, "0");
  return `${mins}:${secs}`;
};

const useStopwatch = (isRunning: boolean) => {
  const [secondsElapsed, setSecondsElapsed] = useState(0);

  useEffect(() => {
    if (!isRunning) {
      return;
    }
    const interval = window.setInterval(() => {
      setSecondsElapsed((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isRunning]);

  const reset = useCallback(() => setSecondsElapsed(0), []);

  return { secondsElapsed, reset };
};

function App() {
  const [mode, setMode] = useState<GameMode>(GAME_MODES[0]);
  const [regions, setRegions] = useState<GameRegion[]>([]);
  const [guessedIds, setGuessedIds] = useState<Set<string>>(new Set());
  const [guess, setGuess] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRunning, setIsRunning] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [highlightMap, setHighlightMap] = useState<Map<string, number>>(
    () => new Map(),
  );
  const debugMode = useMemo(() => {
    if (typeof window === "undefined") {
      return false;
    }
    return new URLSearchParams(window.location.search).get("debug") === "true";
  }, []);
  const { secondsElapsed, reset: resetTimer } = useStopwatch(isRunning);
  const globeRef = useRef<GlobeMethods>();
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const guessedCount = guessedIds.size;
  const totalRegions = regions.length;
  const remaining = totalRegions - guessedCount;
  const allCleared = totalRegions > 0 && guessedCount === totalRegions;

  const guessedRegions = useMemo(
    () => regions.filter((region) => guessedIds.has(region.id)),
    [regions, guessedIds],
  );

  const remainingRegions = useMemo(
    () => regions.filter((region) => !guessedIds.has(region.id)),
    [regions, guessedIds],
  );

  const hoveredName = useMemo(() => {
    if (!hoveredId || !guessedIds.has(hoveredId)) {
      return null;
    }
    const region = regions.find((item) => item.id === hoveredId);
    return region?.name ?? null;
  }, [hoveredId, regions, guessedIds]);

  const loadModeData = useCallback(async (selectedMode: GameMode) => {
    setIsLoading(true);
    setFeedback(null);
    setIsRunning(false);
    resetTimer();
    setGuessedIds(new Set());
    setGuess("");
    setRevealed(false);

    const collection = await selectedMode.loadData();

    const nextRegions: GameRegion[] = collection.features.map(
      (rawFeature, index) => {
        const feature = {
          ...rawFeature,
          properties: {
            ...(rawFeature.properties ?? {}),
          },
        } as Feature<SupportedGeometry, RegionProperties>;

        const props = feature.properties ?? {};
        const id =
          (typeof rawFeature.id === "string" && rawFeature.id) ||
          String(props?.geoid ?? props?.postal ?? index);
        const nameCandidate =
          (typeof props?.name === "string" && props.name) ||
          (typeof props?.ADMIN === "string" && props.ADMIN) ||
          (typeof props?.Name === "string" && props.Name) ||
          `Region ${index + 1}`;
        const name = nameCandidate.trim();

        feature.properties = {
          ...feature.properties,
          __regionId: id,
          __displayName: name,
        };

        const matchers = new Set<string>();
        matchers.add(normalizeName(name));

        if (selectedMode.aliasProvider) {
          selectedMode
            .aliasProvider(feature)
            .forEach((alias) => matchers.add(normalizeName(alias)));
        }

        return {
          id,
          name,
          feature,
          matchers: Array.from(matchers).filter(Boolean),
        };
      },
    );

    nextRegions.sort((a, b) => a.name.localeCompare(b.name));
    setRegions(nextRegions);
    setIsLoading(false);

    window.setTimeout(() => {
      globeRef.current?.pointOfView(selectedMode.initialView, 1000);
    }, 150);
  }, [resetTimer]);

  useEffect(() => {
    loadModeData(mode).catch((error) => {
      console.error(error);
      setFeedback(error instanceof Error ? error.message : String(error));
      setIsLoading(false);
    });
  }, [mode, loadModeData]);

  useEffect(() => {
    if (allCleared) {
      setIsRunning(false);
      setFeedback("🎉 All regions complete!");
    }
  }, [allCleared]);

  const submitGuess = useCallback(
    (rawGuess?: string) => {
      const input = typeof rawGuess === "string" ? rawGuess : guess;
      const normalized = normalizeName(input);
      if (!normalized) {
        setFeedback("Enter a region name first.");
        return;
      }

      const target = regions.find(
        (region) =>
          !guessedIds.has(region.id) &&
          region.matchers.some((matcher) => matcher === normalized),
      );

      if (!target) {
        setFeedback(`"${input.trim()}" is not in this list.`);
        return;
      }

      const nextGuessed = new Set(guessedIds);
      nextGuessed.add(target.id);
      setGuessedIds(nextGuessed);
      setFeedback(`Nice! ${target.name} ✅`);
      setGuess("");
      if (!isRunning) {
        setIsRunning(true);
      }
    },
    [guess, regions, guessedIds, isRunning],
  );

  const handleGuessChange = useCallback(
    (value: string) => {
      setGuess(value);
      const normalized = normalizeName(value);
      if (!normalized) {
        return;
      }

      const match = regions.find(
        (region) =>
          !guessedIds.has(region.id) &&
          region.matchers.some((matcher) => matcher === normalized),
      );

      if (match) {
        submitGuess(value);
      }
    },
    [regions, guessedIds, submitGuess],
  );

  const handleReset = useCallback(() => {
    setGuessedIds(new Set());
    setGuess("");
    setFeedback(null);
    resetTimer();
    setIsRunning(false);
    setRevealed(false);
    globeRef.current?.pointOfView(mode.initialView, 1000);
  }, [mode.initialView, resetTimer]);

  const handleModeChange = useCallback(
    (event: React.ChangeEvent<HTMLSelectElement>) => {
      const nextMode = GAME_MODES.find(
        (item) => item.id === event.target.value,
      );
      if (nextMode && nextMode.id !== mode.id) {
        setMode(nextMode);
      }
    },
    [mode.id],
  );

  const handleReveal = useCallback(() => {
    setRevealed(true);
    setIsRunning(false);
    if (remaining > 0) {
      setFeedback(`Remaining ${mode.revealNoun} listed on the side.`);
    } else {
      setFeedback("Nothing left to reveal — nice work!");
    }
  }, [remaining, mode.revealNoun]);

  const handleToggleRegion = useCallback(
    (region: GameRegion) => {
      if (!debugMode) {
        return;
      }
      const wasMarked = guessedIds.has(region.id);
      setGuessedIds((prev) => {
        const next = new Set(prev);
        if (wasMarked) {
          next.delete(region.id);
        } else {
          next.add(region.id);
        }
        return next;
      });
      setFeedback(
        `Debug: ${wasMarked ? "Unmarked" : "Marked"} ${region.name}`,
      );
    },
    [debugMode, guessedIds],
  );

  const focusRegion = useCallback(
    (region: GameRegion) => {
      const geometry = region.feature.geometry;
      const points =
        geometry.type === "Polygon"
          ? geometry.coordinates.flat()
          : geometry.coordinates.flat(2);

      if (!points.length) {
        return;
      }

      let minLat = Infinity;
      let maxLat = -Infinity;
      let minLng = Infinity;
      let maxLng = -Infinity;

      points.forEach((coord) => {
        if (!Array.isArray(coord) || coord.length < 2) {
          return;
        }
        const [lng, lat] = coord;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
      });

      if (!Number.isFinite(minLat) || !Number.isFinite(maxLat)) {
        return;
      }

      const centerLat = (minLat + maxLat) / 2;
      const centerLng = (minLng + maxLng) / 2;
      const toRad = Math.PI / 180;
      const centerLatRad = centerLat * toRad;
      const centerLngRad = centerLng * toRad;

      let maxAngle = 0;
      points.forEach((coord) => {
        if (!Array.isArray(coord) || coord.length < 2) {
          return;
        }
        const [lng, lat] = coord;
        const latRad = lat * toRad;
        let deltaLng = (lng * toRad) - centerLngRad;
        deltaLng = ((deltaLng + Math.PI) % (2 * Math.PI)) - Math.PI;
        const deltaLat = latRad - centerLatRad;
        const sinLat = Math.sin(deltaLat / 2);
        const sinLng = Math.sin(deltaLng / 2);
        const a =
          sinLat * sinLat +
          Math.cos(centerLatRad) * Math.cos(latRad) * sinLng * sinLng;
        const angle = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
        if (angle > maxAngle) {
          maxAngle = angle;
        }
      });

      const camera = globeRef.current?.camera?.();
      const fovYRad = ((camera?.fov ?? 60) * Math.PI) / 180;
      const aspect = camera?.aspect ??
        (typeof window !== "undefined" && window.innerHeight > 0
          ? window.innerWidth / window.innerHeight
          : 1);
      const fovXRad = 2 * Math.atan(Math.tan(fovYRad / 2) * aspect);
      const targetFraction = 0.8;
      const coverageY = Math.max(0.01, targetFraction * Math.tan(fovYRad / 2));
      const coverageX = Math.max(0.01, targetFraction * Math.tan(fovXRad / 2));
      const sinTheta = Math.sin(maxAngle);
      const cosTheta = Math.cos(maxAngle);
      const distanceY = cosTheta + sinTheta / coverageY;
      const distanceX = cosTheta + sinTheta / coverageX;
      const requiredDistance = Math.max(distanceY, distanceX, 1.05);
      const altitude = Math.min(6, Math.max(0.65, requiredDistance - 1));

      globeRef.current?.pointOfView(
        { lat: centerLat, lng: centerLng, altitude },
        1200,
      );
      setHoveredId(region.id);
      const expiresAt = Date.now() + 3000;
      setHighlightMap((prev) => {
        const next = new Map(prev);
        next.set(region.id, expiresAt);
        return next;
      });
      if (typeof window !== "undefined") {
        window.setTimeout(() => {
          setHighlightMap((prev) => {
            const current = prev.get(region.id);
            if (current !== expiresAt) {
              return prev;
            }
            const next = new Map(prev);
            next.delete(region.id);
            return next;
          });
        }, 3100);
      }
    },
    [setHoveredId],
  );

  const isRegionHighlighted = useCallback(
    (regionId: string) => {
      const expiry = highlightMap.get(regionId);
      return typeof expiry === "number" && expiry > Date.now();
    },
    [highlightMap],
  );

  return (
    <div className="app">
      <div className="map-panel">
        <div className="globe-wrapper">
          <Globe
            ref={globeRef}
            height={undefined}
            width={undefined}
            animateIn={true}
            globeImageUrl={EARTH_TEXTURE}
            bumpImageUrl={EARTH_BUMP}
            backgroundImageUrl={STARFIELD}
            showGraticules
            polygonsData={regions.map((region) => region.feature)}
            polygonCapColor={(feature) => {
              const props = (
                feature as Feature<SupportedGeometry, RegionProperties>
              ).properties;
              const regionId = props?.__regionId ?? "";
              if (isRegionHighlighted(regionId)) {
                return "#facc15";
              }
              return guessedIds.has(regionId)
                ? "#34d399"
                : "rgba(148, 163, 184, 0.38)";
            }}
            polygonSideColor={(feature) => {
              const props = (
                feature as Feature<SupportedGeometry, RegionProperties>
              ).properties;
              const regionId = props?.__regionId ?? "";
              return isRegionHighlighted(regionId)
                ? "rgba(250, 204, 21, 0.75)"
                : "rgba(30, 64, 175, 0.45)";
            }}
            polygonStrokeColor={() => "rgba(15, 23, 42, 0.35)"}
            polygonAltitude={(feature) => {
              const props = (
                feature as Feature<SupportedGeometry, RegionProperties>
              ).properties;
              const regionId = props?.__regionId ?? "";
              if (isRegionHighlighted(regionId)) {
                return 0.05;
              }
              return guessedIds.has(regionId) ? 0.03 : 0.01;
            }}
            polygonLabel={(feature) => {
              const props = (
                feature as Feature<SupportedGeometry, RegionProperties>
              ).properties;
              return guessedIds.has(props?.__regionId ?? "")
                ? props?.__displayName ?? ""
                : "";
            }}
            onPolygonHover={(feature) => {
              const typed = feature as
                | Feature<SupportedGeometry, RegionProperties>
                | null;
              setHoveredId(typed?.properties?.__regionId ?? null);
            }}
            onGlobeReady={() => {
              globeRef.current?.pointOfView(mode.initialView, 1000);
            }}
          />
        </div>

        <div className="top-overlay">
          <div className="brand">
            <h1>which.place</h1>
            <p className="tagline">How fast can you name every region?</p>
          </div>
          <div className="mode-select">
            <label htmlFor="game-mode">Game mode</label>
            <select
              id="game-mode"
              value={mode.id}
              onChange={handleModeChange}
              disabled={isLoading}
            >
              {GAME_MODES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="side-overlay">
          <div className="timer-card">
            <span className="label">Timer</span>
            <strong className="time">{secondsToClock(secondsElapsed)}</strong>
            <div className="timer-actions">
              <button
                type="button"
                onClick={() => setIsRunning((prev) => !prev)}
                className="secondary"
                disabled={allCleared || isLoading}
              >
                {isRunning ? "Pause" : "Start"}
              </button>
              <button type="button" onClick={handleReset} className="secondary">
                Reset
              </button>
            </div>
          </div>

          <div className="progress-card">
            <div className="progress-header">
              <strong>
                {guessedCount}/{totalRegions} complete
              </strong>
              <span>{remaining} remaining</span>
            </div>
            <div className="progress-bar">
              <div
                className="progress-bar__fill"
                style={{
                  width:
                    totalRegions === 0
                      ? "0%"
                      : `${Math.round((guessedCount / totalRegions) * 100)}%`,
                }}
              />
            </div>
            {!allCleared && !revealed && (
              <button
                type="button"
                className="secondary"
                onClick={handleReveal}
                disabled={isLoading}
              >
                Reveal missed {mode.revealNoun}
              </button>
            )}
            <ul className="guessed-list">
              {guessedRegions.map((region) => (
                <li key={region.id}>
                  <button
                    type="button"
                    className={`region-toggle${
                      isRegionHighlighted(region.id)
                        ? " region-toggle--active"
                        : ""
                    }`}
                    onClick={() => focusRegion(region)}
                    onMouseEnter={() => setHoveredId(region.id)}
                    onMouseLeave={() => setHoveredId(null)}
                  >
                    {debugMode && (
                      <input
                        type="checkbox"
                        checked={guessedIds.has(region.id)}
                        onChange={() => handleToggleRegion(region)}
                        onClick={(event) => event.stopPropagation()}
                      />
                    )}
                    <span className="region-toggle__label">{region.name}</span>
                  </button>
                </li>
              ))}
            </ul>
            {revealed && remainingRegions.length > 0 && (
              <>
                <h3>Missed {mode.revealNoun}</h3>
                <ul className="missed-list">
                  {remainingRegions.map((region) => (
                    <li key={region.id}>
                      <button
                        type="button"
                        className={`region-toggle region-toggle--missed${
                          isRegionHighlighted(region.id)
                            ? " region-toggle--active"
                            : ""
                        }`}
                        onClick={() => focusRegion(region)}
                        onMouseEnter={() => setHoveredId(region.id)}
                        onMouseLeave={() => setHoveredId(null)}
                      >
                        {debugMode && (
                          <input
                            type="checkbox"
                            checked={guessedIds.has(region.id)}
                            onChange={() => handleToggleRegion(region)}
                            onClick={(event) => event.stopPropagation()}
                          />
                        )}
                        <span className="region-toggle__label">{region.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {revealed && remainingRegions.length === 0 && (
              <p className="all-clear">No missed regions — amazing run!</p>
            )}
          </div>
        </div>

        <div className="guess-overlay">
          <p className="instructions">{mode.instructions}</p>
          {hoveredName && (
            <span className="hovered">
              Looking at: <strong>{hoveredName}</strong>
            </span>
          )}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              submitGuess();
            }}
          >
            <label className="sr-only" htmlFor="guess">
              Enter a country or state name
            </label>
            <input
              id="guess"
              type="text"
              autoComplete="off"
              placeholder="Type a name and hit enter…"
              value={guess}
              onChange={(event) => handleGuessChange(event.target.value)}
              disabled={allCleared || isLoading}
            />
            <button type="submit" disabled={allCleared || isLoading}>
              Submit
            </button>
          </form>
          {feedback && <p className="feedback">{feedback}</p>}
        </div>
      </div>
    </div>
  );
}

export default App;
