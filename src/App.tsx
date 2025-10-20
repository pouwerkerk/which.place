import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Globe, { GlobeMethods } from "react-globe.gl";
import type {
  Feature,
  FeatureCollection,
  GeoJsonProperties,
  MultiPolygon,
  Polygon,
} from "geojson";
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
  dataPath: string;
  instructions: string;
  initialView: { lat: number; lng: number; altitude: number };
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
  Alabama: ["AL"],
  Alaska: ["AK"],
  Arizona: ["AZ"],
  Arkansas: ["AR"],
  California: ["CA"],
  Colorado: ["CO"],
  Connecticut: ["CT"],
  Delaware: ["DE"],
  Florida: ["FL"],
  Georgia: ["GA"],
  Hawaii: ["HI"],
  Idaho: ["ID"],
  Illinois: ["IL"],
  Indiana: ["IN"],
  Iowa: ["IA"],
  Kansas: ["KS"],
  Kentucky: ["KY"],
  Louisiana: ["LA"],
  Maine: ["ME"],
  Maryland: ["MD"],
  Massachusetts: ["MA"],
  Michigan: ["MI"],
  Minnesota: ["MN"],
  Mississippi: ["MS"],
  Missouri: ["MO"],
  Montana: ["MT"],
  Nebraska: ["NE"],
  Nevada: ["NV"],
  "New Hampshire": ["NH"],
  "New Jersey": ["NJ"],
  "New Mexico": ["NM"],
  "New York": ["NY"],
  "North Carolina": ["NC"],
  "North Dakota": ["ND"],
  Ohio: ["OH"],
  Oklahoma: ["OK"],
  Oregon: ["OR"],
  Pennsylvania: ["PA"],
  "Rhode Island": ["RI"],
  "South Carolina": ["SC"],
  "South Dakota": ["SD"],
  Tennessee: ["TN"],
  Texas: ["TX"],
  Utah: ["UT"],
  Vermont: ["VT"],
  Virginia: ["VA"],
  Washington: ["WA"],
  "West Virginia": ["WV"],
  Wisconsin: ["WI"],
  Wyoming: ["WY"],
  "District of Columbia": ["DC", "Washington DC", "Washington D.C."],
};

const GAME_MODES: GameMode[] = [
  {
    id: "usa-states",
    label: "USA · 50 States",
    dataPath: "/us-states.geojson",
    instructions: "Type each state name (or postal code) before time runs out.",
    initialView: { lat: 38, lng: -96, altitude: 2.8 },
    aliasProvider: (feature) => {
      const name = String(feature.properties?.name ?? "");
      return STATE_ALIASES[name] ?? [];
    },
  },
  {
    id: "world-countries",
    label: "World · Countries",
    dataPath: "/world-countries.geojson",
    instructions: "Name every country on the globe. ISO codes work too.",
    initialView: { lat: 10, lng: 15, altitude: 2.9 },
    aliasProvider: (feature) => {
      const props = feature.properties ?? {};
      const aliases: string[] = [];
      const maybePush = (value: unknown) => {
        if (typeof value === "string" && value.trim().length > 0) {
          aliases.push(value);
        }
      };
      maybePush((props as Record<string, unknown>)["ISO3166-1-Alpha-3"]);
      maybePush((props as Record<string, unknown>)["ISO3166-1-Alpha-2"]);
      maybePush((props as Record<string, unknown>)["formal_en"]);
      maybePush((props as Record<string, unknown>)["formal_fr"]);
      return aliases;
    },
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

    const response = await fetch(selectedMode.dataPath);
    if (!response.ok) {
      throw new Error(`Unable to load data for ${selectedMode.label}`);
    }
    const collection = (await response.json()) as FeatureCollection<
      SupportedGeometry
    >;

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

        if (typeof props?.postal === "string") {
          matchers.add(normalizeName(props.postal));
        }
        if (typeof props?.iso_a3 === "string") {
          matchers.add(normalizeName(props.iso_a3));
        }
        if (typeof props?.iso_a2 === "string") {
          matchers.add(normalizeName(props.iso_a2));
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

  const submitGuess = useCallback(() => {
    const normalized = normalizeName(guess);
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
      setFeedback(`"${guess.trim()}" is not in this list.`);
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
  }, [guess, regions, guessedIds, isRunning]);

  const handleReset = useCallback(() => {
    setGuessedIds(new Set());
    setGuess("");
    setFeedback(null);
    resetTimer();
    setIsRunning(false);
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

  return (
    <div className="app">
      <header className="app__header">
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
      </header>

      <main className="app__content">
        <section className="map-panel">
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
                return guessedIds.has(props?.__regionId ?? "")
                  ? "#34d399"
                  : "rgba(148, 163, 184, 0.38)";
              }}
              polygonSideColor={() => "rgba(30, 64, 175, 0.45)"}
              polygonStrokeColor={() => "rgba(15, 23, 42, 0.35)"}
              polygonAltitude={(feature) => {
                const props = (
                  feature as Feature<SupportedGeometry, RegionProperties>
                ).properties;
                return guessedIds.has(props?.__regionId ?? "") ? 0.03 : 0.01;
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
          <div className="guess-overlay">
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
                onChange={(event) => setGuess(event.target.value)}
                disabled={allCleared || isLoading}
              />
              <button type="submit" disabled={allCleared || isLoading}>
                Submit
              </button>
            </form>
            {feedback && <p className="feedback">{feedback}</p>}
          </div>
          <div className="map-meta">
            <p>{mode.instructions}</p>
            {hoveredName && (
              <span className="hovered">
                Looking at: <strong>{hoveredName}</strong>
              </span>
            )}
          </div>
        </section>

        <aside className="sidebar">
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
              <button
                type="button"
                onClick={handleReset}
                className="secondary"
              >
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
            <div className="list-columns">
              <div>
                <h3>Completed</h3>
                <ul>
                  {guessedRegions.map((region) => (
                    <li key={region.id}>{region.name}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3>To find</h3>
                <ul>
                  {remainingRegions.map((region) => (
                    <li key={region.id}>{region.name}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}

export default App;
