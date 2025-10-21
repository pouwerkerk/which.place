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
import worldCountries from "world-countries";
import "./App.css";

type SupportedGeometry = Polygon | MultiPolygon;

const EARTH_TEXTURE =
  "https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg";
const EARTH_BUMP =
  "https://unpkg.com/three-globe/example/img/earth-topology.png";
const STARFIELD = "https://unpkg.com/three-globe/example/img/night-sky.png";

const resolveMouseButton = (event: any): number | null => {
  if (!event) {
    return null;
  }
  const primaryButton = typeof event.button === "number" ? event.button : null;
  const sourceEvent =
    event.nativeEvent ?? event.sourceEvent ?? event.pointerEvent ?? null;
  const buttonFromSource = sourceEvent ? sourceEvent.button : null;
  const ctrlKey = Boolean(event.ctrlKey || sourceEvent?.ctrlKey);
  const metaKey = Boolean(event.metaKey || sourceEvent?.metaKey);
  const resolvedButton =
    primaryButton ??
    (typeof buttonFromSource === "number" ? buttonFromSource : null);

  if (
    (resolvedButton === 0 || resolvedButton === null) &&
    (ctrlKey || metaKey)
  ) {
    return 2;
  }

  if (typeof resolvedButton === "number") {
    return resolvedButton;
  }
  return null;
};

type GameMode = {
  id: string;
  label: string;
  instructions: string;
  initialView: { lat: number; lng: number; altitude: number };
  revealNoun: string;
  loadData: () => Promise<FeatureCollection<SupportedGeometry>>;
  aliasProvider?: (feature: Feature<SupportedGeometry>) => string[];
  regionFilter?: (region: GameRegion) => boolean;
  optionalRegionIds?: string[];
  optionalRegionNames?: string[];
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
  __continent?: string | null;
  __subregion?: string | null;
  __optional?: boolean;
};

type CountryMeta = {
  continent: string | null;
  subregion: string | null;
  commonName: string | null;
  officialName: string | null;
  altSpellings: string[];
};

const COUNTRY_ALIASES: Record<string, string[]> = {
  "840": ["united states", "united states of america", "usa", "us"],
  "124": ["canada"],
  "036": ["australia"],
  "356": ["india", "bharat"],
  "250": ["france"],
  "276": ["germany", "deutschland"],
  "380": ["italy", "italia"],
  "392": ["japan", "nippon", "nihon"],
  "826": ["united kingdom", "uk", "great britain", "britain"],
  "156": ["china", "people's republic of china"],
  "643": ["russia", "russian federation"],
  "710": ["south africa", "republic of south africa"],
  "214": ["dominican republic"],
  "275": ["palestine", "state of palestine"],
};

const COUNTRY_META_BY_ISO_N3: Map<string, CountryMeta> = new Map(
  worldCountries
    .filter(
      (entry: any) => typeof entry.ccn3 === "string" && entry.ccn3.length > 0
    )
    .map((entry: any) => [
      entry.ccn3.padStart(3, "0"),
      {
        continent: typeof entry.region === "string" ? entry.region : null,
        subregion: typeof entry.subregion === "string" ? entry.subregion : null,
        commonName:
          typeof entry.name?.common === "string" ? entry.name.common : null,
        officialName:
          typeof entry.name?.official === "string" ? entry.name.official : null,
        altSpellings: Array.isArray(entry.altSpellings)
          ? entry.altSpellings.filter(
              (value: unknown): value is string =>
                typeof value === "string" && value.trim().length > 0
            )
          : [],
      } satisfies CountryMeta,
    ])
);

const CONTINENT_FILTERS: Record<string, (region: GameRegion) => boolean> = {
  Africa: (region) => region.feature.properties?.__continent === "Africa",
  Asia: (region) => region.feature.properties?.__continent === "Asia",
  Europe: (region) => region.feature.properties?.__continent === "Europe",
  "North America": (region) => {
    const continent = region.feature.properties?.__continent;
    const subregion = region.feature.properties?.__subregion ?? "";
    if (continent !== "Americas") {
      return false;
    }
    return [
      "North America",
      "Northern America",
      "Caribbean",
      "Central America",
    ].includes(subregion);
  },
  "South America": (region) =>
    region.feature.properties?.__continent === "Americas" &&
    region.feature.properties?.__subregion === "South America",
  Oceania: (region) => region.feature.properties?.__continent === "Oceania",
};

const worldAliasProvider = (feature: Feature<SupportedGeometry>) => {
  const aliases = new Set<string>();
  const rawId =
    (typeof feature.id === "string" && feature.id) ||
    (typeof feature.properties?.__regionId === "string"
      ? feature.properties?.__regionId
      : "");
  const isoN3 = rawId.padStart(3, "0");
  const meta = COUNTRY_META_BY_ISO_N3.get(isoN3);
  const configuredAliases = COUNTRY_ALIASES[isoN3] ?? [];

  const addAlias = (value: string | null | undefined) => {
    if (typeof value === "string" && value.trim().length > 0) {
      aliases.add(value);
    }
  };

  addAlias(meta?.commonName);
  addAlias(meta?.officialName);
  configuredAliases.forEach(addAlias);

  return Array.from(aliases);
};

const STATE_ALIASES: Record<string, string[]> = {
  "District of Columbia": [
    "Washington DC",
    "Washington D.C.",
    "Washington, D.C.",
  ],
};

const loadUsStates = async (): Promise<
  FeatureCollection<SupportedGeometry>
> => {
  const topoModule = await import("us-atlas/states-10m.json?json");
  const topology = topoModule.default as Topology;
  const collection = topoFeature(
    topology,
    (topology.objects as Record<string, unknown>)["states"] as any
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

const loadWorldCountries = async (): Promise<
  FeatureCollection<SupportedGeometry>
> => {
  const topoModule = await import("world-atlas/countries-110m.json?json");
  const topology = topoModule.default as Topology;
  const collection = topoFeature(
    topology,
    (topology.objects as Record<string, unknown>)["countries"] as any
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
    optionalRegionIds: ["72"],
    optionalRegionNames: [
      "American Samoa",
      "Commonwealth of the Northern Mariana Islands",
      "District of Columbia",
      "Guam",
      "Puerto Rico",
      "United States Virgin Islands",
    ],
  },
  {
    id: "world-countries",
    label: "World · Countries",
    instructions: "Name every country on the globe. Full names only!",
    initialView: { lat: 10, lng: 15, altitude: 2.9 },
    revealNoun: "countries",
    loadData: loadWorldCountries,
    aliasProvider: worldAliasProvider,
    optionalRegionIds: ["275"],
    optionalRegionNames: ["Palestine"],
  },
  {
    id: "continent-africa",
    label: "Africa · Countries",
    instructions: "Race through every African nation.",
    initialView: { lat: 7, lng: 21, altitude: 2.7 },
    revealNoun: "countries",
    loadData: loadWorldCountries,
    aliasProvider: worldAliasProvider,
    regionFilter: CONTINENT_FILTERS["Africa"],
  },
  {
    id: "continent-asia",
    label: "Asia · Countries",
    instructions: "How fast can you cover Asia?",
    initialView: { lat: 29, lng: 95, altitude: 2.8 },
    revealNoun: "countries",
    loadData: loadWorldCountries,
    aliasProvider: worldAliasProvider,
    regionFilter: CONTINENT_FILTERS["Asia"],
    optionalRegionIds: ["275"],
    optionalRegionNames: ["Palestine"],
  },
  {
    id: "continent-europe",
    label: "Europe · Countries",
    instructions: "Name every country in Europe.",
    initialView: { lat: 54, lng: 15, altitude: 3 },
    revealNoun: "countries",
    loadData: loadWorldCountries,
    aliasProvider: worldAliasProvider,
    regionFilter: CONTINENT_FILTERS["Europe"],
  },
  {
    id: "continent-north-america",
    label: "North America · Countries",
    instructions: "From Canada to the Caribbean, list them all.",
    initialView: { lat: 30, lng: -90, altitude: 2.7 },
    revealNoun: "countries",
    loadData: loadWorldCountries,
    aliasProvider: worldAliasProvider,
    regionFilter: CONTINENT_FILTERS["North America"],
  },
  {
    id: "continent-south-america",
    label: "South America · Countries",
    instructions: "Conquer every country in South America.",
    initialView: { lat: -15, lng: -60, altitude: 2.7 },
    revealNoun: "countries",
    loadData: loadWorldCountries,
    aliasProvider: worldAliasProvider,
    regionFilter: CONTINENT_FILTERS["South America"],
    optionalRegionNames: ["Falkland Is."],
  },
  {
    id: "continent-oceania",
    label: "Oceania · Countries",
    instructions: "Island-hop through Oceania's nations.",
    initialView: { lat: -20, lng: 140, altitude: 2.9 },
    revealNoun: "countries",
    loadData: loadWorldCountries,
    aliasProvider: worldAliasProvider,
    regionFilter: CONTINENT_FILTERS["Oceania"],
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
    () => new Map()
  );
  const [highlightProgress, setHighlightProgress] = useState<Map<string, number>>(
    () => new Map()
  );
  const [pendingReveal, setPendingReveal] = useState<GameRegion | null>(null);
  const debugMode = useMemo(() => {
    if (typeof window === "undefined") {
      return false;
    }
    return new URLSearchParams(window.location.search).get("debug") === "true";
  }, []);
  const { secondsElapsed, reset: resetTimer } = useStopwatch(isRunning);
  const globeRef = useRef<GlobeMethods>();
  const globeContainerRef = useRef<HTMLDivElement | null>(null);
  const [globeDimensions, setGlobeDimensions] = useState({
    width: 0,
    height: 0,
  });
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const requiredRegions = useMemo(
    () => regions.filter((region) => !region.feature.properties?.__optional),
    [regions]
  );

  const optionalRegions = useMemo(
    () => regions.filter((region) => region.feature.properties?.__optional),
    [regions]
  );

  const regionById = useMemo(() => {
    const map = new Map<string, GameRegion>();
    regions.forEach((region) => {
      map.set(region.id, region);
    });
    return map;
  }, [regions]);

  const guessedRequiredRegions = useMemo(
    () => requiredRegions.filter((region) => guessedIds.has(region.id)),
    [requiredRegions, guessedIds]
  );

  const guessedOptionalRegions = useMemo(
    () => optionalRegions.filter((region) => guessedIds.has(region.id)),
    [optionalRegions, guessedIds]
  );

  const completedRegions = useMemo(() => {
    return [...guessedRequiredRegions, ...guessedOptionalRegions].sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [guessedRequiredRegions, guessedOptionalRegions]);

  const remainingRequiredRegions = useMemo(
    () => requiredRegions.filter((region) => !guessedIds.has(region.id)),
    [requiredRegions, guessedIds]
  );

  const requiredCount = requiredRegions.length;
  const requiredGuessedCount = guessedRequiredRegions.length;
  const optionalGuessedCount = guessedOptionalRegions.length;
  const remainingRequiredCount = remainingRequiredRegions.length;
  const progressTotal = requiredCount + optionalGuessedCount;
  const completedDisplayCount = requiredGuessedCount + optionalGuessedCount;
  const allCleared = requiredCount > 0 && remainingRequiredCount === 0;

  const hoveredName = useMemo(() => {
    if (!hoveredId || !guessedIds.has(hoveredId)) {
      return null;
    }
    const region = regions.find((item) => item.id === hoveredId);
    return region?.name ?? null;
  }, [hoveredId, regions, guessedIds]);

  const loadModeData = useCallback(
    async (selectedMode: GameMode) => {
      setIsLoading(true);
      setFeedback(null);
      setIsRunning(false);
      resetTimer();
      setGuessedIds(new Set());
      setGuess("");
      setRevealed(false);
      setPendingReveal(null);

      const collection = await selectedMode.loadData();

      const optionalIdSet = new Set<string>();
      for (const value of selectedMode.optionalRegionIds ?? []) {
        const trimmed = value.trim();
        if (!trimmed) {
          continue;
        }
        optionalIdSet.add(trimmed);
        optionalIdSet.add(trimmed.padStart(3, "0"));
        optionalIdSet.add(trimmed.padStart(2, "0"));
      }
      const optionalNameSet = new Set<string>(
        (selectedMode.optionalRegionNames ?? [])
          .map((entry) => normalizeName(entry))
          .filter((entry) => entry.length > 0)
      );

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
          const normalizedName = normalizeName(name);
          const normalizedId = id.padStart(3, "0");

          const countryMeta = COUNTRY_META_BY_ISO_N3.get(normalizedId);
          const isOptional =
            optionalIdSet.has(id) ||
            optionalIdSet.has(normalizedId) ||
            optionalNameSet.has(normalizedName);

          feature.properties = {
            ...feature.properties,
            __regionId: id,
            __displayName: name,
            __continent: countryMeta?.continent ?? null,
            __subregion: countryMeta?.subregion ?? null,
            __optional: isOptional,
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
        }
      );

      let filteredRegions = nextRegions;
      if (selectedMode.regionFilter) {
        filteredRegions = filteredRegions.filter(selectedMode.regionFilter);
      }

      filteredRegions.sort((a, b) => a.name.localeCompare(b.name));
      setRegions(filteredRegions);
      setIsLoading(false);

      window.setTimeout(() => {
        globeRef.current?.pointOfView(selectedMode.initialView, 1000);
      }, 150);
    },
    [resetTimer]
  );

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

  // Animate highlight fade in/out
  useEffect(() => {
    if (highlightMap.size === 0) {
      setHighlightProgress(new Map());
      return;
    }

    const fadeInDuration = 300; // 300ms fade in
    const fadeOutDuration = 300; // 300ms fade out
    const totalDuration = 3000; // total 3 seconds
    const visibleDuration = totalDuration - fadeInDuration - fadeOutDuration;

    let animationFrameId: number;
    const startTime = Date.now();

    const animate = () => {
      const now = Date.now();
      const newProgress = new Map<string, number>();

      highlightMap.forEach((expiresAt, regionId) => {
        const timeRemaining = expiresAt - now;

        if (timeRemaining <= 0) {
          // Highlight expired
          return;
        }

        const elapsed = totalDuration - timeRemaining;

        let progress = 0;
        if (elapsed < fadeInDuration) {
          // Fade in
          progress = elapsed / fadeInDuration;
        } else if (elapsed < fadeInDuration + visibleDuration) {
          // Fully visible
          progress = 1;
        } else {
          // Fade out
          const fadeOutElapsed = elapsed - fadeInDuration - visibleDuration;
          progress = 1 - (fadeOutElapsed / fadeOutDuration);
        }

        newProgress.set(regionId, Math.max(0, Math.min(1, progress)));
      });

      setHighlightProgress(newProgress);

      if (newProgress.size > 0) {
        animationFrameId = requestAnimationFrame(animate);
      }
    };

    animationFrameId = requestAnimationFrame(animate);

    return () => {
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
      }
    };
  }, [highlightMap]);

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
          region.matchers.some((matcher) => matcher === normalized)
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
    [guess, regions, guessedIds, isRunning]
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
          region.matchers.some((matcher) => matcher === normalized)
      );

      if (match) {
        submitGuess(value);
      }
    },
    [regions, guessedIds, submitGuess]
  );

  const handleReset = useCallback(() => {
    setGuessedIds(new Set());
    setGuess("");
    setFeedback(null);
    resetTimer();
    setIsRunning(false);
    setRevealed(false);
    setPendingReveal(null);
    globeRef.current?.pointOfView(mode.initialView, 1000);
  }, [mode.initialView, resetTimer]);

  const handleModeChange = useCallback(
    (event: React.ChangeEvent<HTMLSelectElement>) => {
      const nextMode = GAME_MODES.find(
        (item) => item.id === event.target.value
      );
      if (nextMode && nextMode.id !== mode.id) {
        setMode(nextMode);
      }
    },
    [mode.id]
  );

  const handleReveal = useCallback(() => {
    setRevealed(true);
    setIsRunning(false);
    if (remainingRequiredCount > 0) {
      setFeedback(`Remaining ${mode.revealNoun} listed on the side.`);
    } else {
      setFeedback("Nothing left to reveal — nice work!");
    }
  }, [remainingRequiredCount, mode.revealNoun]);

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
      setFeedback(`Debug: ${wasMarked ? "Unmarked" : "Marked"} ${region.name}`);
    },
    [debugMode, guessedIds]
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
        let deltaLng = lng * toRad - centerLngRad;
        deltaLng = ((deltaLng + Math.PI) % (2 * Math.PI)) - Math.PI;
        const deltaLat = latRad - centerLatRad;
        const sinLat = Math.sin(deltaLat / 2);
        const sinLng = Math.sin(deltaLng / 2);
        const a =
          sinLat * sinLat +
          Math.cos(centerLatRad) * Math.cos(latRad) * sinLng * sinLng;
        const angle =
          2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
        if (angle > maxAngle) {
          maxAngle = angle;
        }
      });

      const camera = globeRef.current?.camera?.();
      const fovYRad = ((camera?.fov ?? 60) * Math.PI) / 180;
      const aspect =
        camera?.aspect ??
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
        1200
      );
      setHoveredId(region.id);
      const expiresAt = Date.now() + 3000;
      // Clear all highlights and set only the new one
      setHighlightMap(() => {
        const next = new Map();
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
    [setHoveredId]
  );

  const handleRevealCancel = useCallback(() => {
    setPendingReveal(null);
  }, []);

  const handleRevealConfirm = useCallback(() => {
    if (!pendingReveal) {
      return;
    }
    focusRegion(pendingReveal);
    setGuessedIds((prev) => {
      if (prev.has(pendingReveal.id)) {
        return prev;
      }
      const next = new Set(prev);
      next.add(pendingReveal.id);
      return next;
    });
    setFeedback(`Revealed ${pendingReveal.name}.`);
    setPendingReveal(null);
  }, [pendingReveal, focusRegion]);

  const isRegionHighlighted = useCallback(
    (regionId: string) => {
      const expiry = highlightMap.get(regionId);
      return typeof expiry === "number" && expiry > Date.now();
    },
    [highlightMap]
  );

  useEffect(() => {
    const container = globeContainerRef.current;
    if (!container || typeof ResizeObserver === "undefined") {
      return;
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) {
        return;
      }
      const { width, height } = entry.contentRect;
      setGlobeDimensions((current) => {
        if (
          Math.abs(current.width - width) < 1 &&
          Math.abs(current.height - height) < 1
        ) {
          return current;
        }
        return { width, height };
      });
    });

    observer.observe(container);

    return () => observer.disconnect();
  }, []);

  return (
    <div className="app">
      <div className="map-panel">
        <div
          className="globe-wrapper"
          ref={globeContainerRef}
          onContextMenu={(event) => event.preventDefault()}
        >
          <Globe
            ref={globeRef}
            height={
              globeDimensions.height > 0 ? globeDimensions.height : undefined
            }
            width={
              globeDimensions.width > 0 ? globeDimensions.width : undefined
            }
            animateIn={true}
            globeImageUrl={EARTH_TEXTURE}
            bumpImageUrl={EARTH_BUMP}
            backgroundImageUrl={STARFIELD}
            showGraticules
            polygonsData={regions.map((region) => region.feature)}
            polygonsTransitionDuration={300}
            polygonCapColor={(feature) => {
              const props = (
                feature as Feature<SupportedGeometry, RegionProperties>
              ).properties;
              const regionId = props?.__regionId ?? "";
              const progress = highlightProgress.get(regionId) ?? 0;

              if (progress > 0) {
                // Interpolate between base color and yellow
                const baseColor = guessedIds.has(regionId)
                  ? [52, 211, 153] // #34d399
                  : [148, 163, 184]; // rgb(148, 163, 184)
                const highlightColor = [250, 204, 21]; // #facc15

                const r = Math.round(baseColor[0] + (highlightColor[0] - baseColor[0]) * progress);
                const g = Math.round(baseColor[1] + (highlightColor[1] - baseColor[1]) * progress);
                const b = Math.round(baseColor[2] + (highlightColor[2] - baseColor[2]) * progress);

                return `rgb(${r}, ${g}, ${b})`;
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
              const progress = highlightProgress.get(regionId) ?? 0;

              if (progress > 0) {
                // Interpolate between base and highlight side color
                const baseColor = [30, 64, 175]; // rgba(30, 64, 175)
                const highlightColor = [250, 204, 21]; // rgba(250, 204, 21)

                const r = Math.round(baseColor[0] + (highlightColor[0] - baseColor[0]) * progress);
                const g = Math.round(baseColor[1] + (highlightColor[1] - baseColor[1]) * progress);
                const b = Math.round(baseColor[2] + (highlightColor[2] - baseColor[2]) * progress);
                const alpha = 0.45 + (0.75 - 0.45) * progress;

                return `rgba(${r}, ${g}, ${b}, ${alpha})`;
              }

              return "rgba(30, 64, 175, 0.45)";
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
              const typed = feature as Feature<
                SupportedGeometry,
                RegionProperties
              > | null;
              setHoveredId(typed?.properties?.__regionId ?? null);
            }}
            onPolygonClick={(feature, event) => {
              const props = (
                feature as Feature<SupportedGeometry, RegionProperties>
              ).properties;

              const regionId = props?.__regionId ?? "";
              const region = regionById.get(regionId);
              if (!region) {
                return;
              }
              const button = resolveMouseButton(event);
              if (button === 0) {
                focusRegion(region);
              }
            }}
            onPolygonRightClick={(feature, event) => {
              const props = (
                feature as Feature<SupportedGeometry, RegionProperties>
              ).properties;
              const regionId = props?.__regionId ?? "";
              const region = regionById.get(regionId);
              if (!region) {
                return;
              }
              if (event && typeof event.stopPropagation === "function") {
                event.stopPropagation();
              }
              if (event && typeof event.preventDefault === "function") {
                event.preventDefault();
              }
              setPendingReveal(region);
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
                {completedDisplayCount}/{progressTotal} complete
              </strong>
              <span>{remainingRequiredCount} required remaining</span>
            </div>
            <div className="progress-bar">
              <div
                className="progress-bar__fill"
                style={{
                  width:
                    progressTotal === 0
                      ? "0%"
                      : `${Math.round(
                          (completedDisplayCount / progressTotal) * 100
                        )}%`,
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
              {completedRegions.map((region) => (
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
                    <span className="region-toggle__label">
                      {region.name}
                      {region.feature.properties?.__optional && (
                        <span className="optional-tag">Optional</span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {revealed && remainingRequiredRegions.length > 0 && (
              <>
                <h3>Missed {mode.revealNoun}</h3>
                <ul className="missed-list">
                  {remainingRequiredRegions.map((region) => (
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
                        <span className="region-toggle__label">
                          {region.name}
                          {region.feature.properties?.__optional && (
                            <span className="optional-tag">Optional</span>
                          )}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {revealed && remainingRequiredRegions.length === 0 && (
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
        {pendingReveal && (
          <div
            className="modal-backdrop"
            role="presentation"
            onClick={handleRevealCancel}
          >
            <div
              className="modal-card"
              role="dialog"
              aria-modal="true"
              aria-labelledby="reveal-modal-title"
              onClick={(event) => event.stopPropagation()}
            >
              <h2 id="reveal-modal-title">Reveal this region?</h2>
              <p>
                Revealing will mark the answer as completed and introduce its
                name into your list. Are you sure you want to see it now?
              </p>
              <div className="modal-actions">
                <button type="button" onClick={handleRevealConfirm}>
                  Reveal
                </button>
                <button
                  type="button"
                  className="secondary"
                  onClick={handleRevealCancel}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
