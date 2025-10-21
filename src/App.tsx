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
    <div className="h-screen text-slate-900 relative overflow-hidden">
      <div className="relative h-full w-full bg-gradient-to-br from-slate-900 via-slate-800 to-sky-500 text-slate-50">
        <div
          className="globe-wrapper h-full"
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

        <div className="absolute top-6 left-6 flex items-start gap-8 px-5 py-4 rounded-2xl bg-slate-900/55 backdrop-blur-md max-lg:flex-col max-lg:gap-3 max-lg:left-1/2 max-lg:-translate-x-1/2 max-lg:right-auto max-lg:w-[min(520px,90%)] max-lg:text-center">
          <div className="flex flex-col gap-1">
            <h1 className="m-0 text-[1.8rem]">which.place</h1>
            <p className="m-0 text-[#cbd5f5] text-[0.95rem]">How fast can you name every region?</p>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="game-mode">Game mode</label>
            <select
              id="game-mode"
              value={mode.id}
              onChange={handleModeChange}
              disabled={isLoading}
              className="text-base py-1.5 px-2.5 rounded-lg border border-slate-400 bg-slate-900/85 text-slate-50 focus:outline focus:outline-2 focus:outline-sky-300/60"
            >
              {GAME_MODES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="absolute top-6 right-6 flex flex-col gap-4 w-[min(320px,28vw)] max-h-[calc(100vh-3rem)] overflow-y-auto p-1 rounded-2xl bg-slate-900/45 backdrop-blur-sm max-lg:top-auto max-lg:bottom-[9.5rem] max-lg:right-1/2 max-lg:translate-x-1/2 max-lg:w-[min(520px,90%)] max-lg:bg-slate-900/60 max-lg:max-h-[45vh]">
          <div className="bg-slate-900/85 border-slate-700/85 rounded-xl px-4 py-4 shadow-[0_12px_26px_rgba(15,23,42,0.08)] flex flex-col gap-3">
            <span className="text-xs uppercase tracking-wider text-slate-500">Timer</span>
            <strong className="text-[2rem]">{secondsToClock(secondsElapsed)}</strong>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIsRunning((prev) => !prev)}
                className="bg-slate-200 text-slate-900 font-medium text-base py-2 px-3.5 rounded-xl cursor-pointer transition-all hover:not(:disabled):-translate-y-px hover:not(:disabled):shadow-[0_10px_20px_rgba(14,165,233,0.3)] disabled:cursor-not-allowed disabled:opacity-60"
                disabled={allCleared || isLoading}
              >
                {isRunning ? "Pause" : "Start"}
              </button>
              <button type="button" onClick={handleReset} className="bg-slate-200 text-slate-900 font-medium text-base py-2 px-3.5 rounded-xl cursor-pointer transition-all hover:not(:disabled):-translate-y-px hover:not(:disabled):shadow-[0_10px_20px_rgba(14,165,233,0.3)] disabled:cursor-not-allowed disabled:opacity-60">
                Reset
              </button>
            </div>
          </div>

          <div className="bg-slate-900/85 border-slate-700/85 rounded-xl px-4 py-4 shadow-[0_12px_26px_rgba(15,23,42,0.08)] flex flex-col gap-3">
            <div className="flex justify-between items-baseline text-[0.95rem]">
              <strong>
                {completedDisplayCount}/{progressTotal} complete
              </strong>
              <span>{remainingRequiredCount} required remaining</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full bg-gradient-to-br from-emerald-400 to-emerald-500 transition-[width] duration-200"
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
                className="bg-slate-200 text-slate-900 font-medium text-base py-2 px-3.5 rounded-xl cursor-pointer transition-all hover:not(:disabled):-translate-y-px hover:not(:disabled):shadow-[0_10px_20px_rgba(14,165,233,0.3)] disabled:cursor-not-allowed disabled:opacity-60"
                onClick={handleReveal}
                disabled={isLoading}
              >
                Reveal missed {mode.revealNoun}
              </button>
            )}
            <ul className="list-none m-0 p-0 max-h-[200px] overflow-y-auto grid gap-1">
              {completedRegions.map((region) => (
                <li key={region.id} className="text-[0.85rem]">
                  <button
                    type="button"
                    className={`w-full flex items-center gap-1.5 text-inherit font-inherit cursor-pointer py-1.5 px-1.5 rounded-xl transition-all duration-150 hover:no-underline hover:bg-slate-200 hover:-translate-y-px ${
                      isRegionHighlighted(region.id)
                        ? "shadow-[0_0_18px_rgba(250,204,21,0.55)] bg-yellow-400/[0.18] border-yellow-400/60"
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
                        className="pointer-events-auto w-4 h-4 accent-sky-600 m-0"
                      />
                    )}
                    <span className="flex-1 text-left flex items-center gap-1.5">
                      {region.name}
                      {region.feature.properties?.__optional && (
                        <span className="inline-flex items-center py-0.5 px-1.5 rounded-full bg-yellow-400/25 text-amber-700 text-[0.68rem] font-semibold uppercase tracking-wide">Optional</span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {revealed && remainingRequiredRegions.length > 0 && (
              <>
                <h3 className="m-0 mb-1 text-[0.95rem]">Missed {mode.revealNoun}</h3>
                <ul className="list-none mt-3 mb-0 p-0 max-h-[200px] overflow-y-auto grid gap-1">
                  {remainingRequiredRegions.map((region) => (
                    <li key={region.id} className="text-[0.85rem]">
                      <button
                        type="button"
                        className={`w-full flex items-center gap-1.5 text-inherit font-inherit cursor-pointer py-1.5 px-1.5 rounded-xl transition-all duration-150 bg-yellow-100/15 border-amber-500/40 text-amber-700 hover:no-underline hover:bg-amber-500/25 ${
                          isRegionHighlighted(region.id)
                            ? "shadow-[0_0_18px_rgba(250,204,21,0.55)] bg-yellow-400/[0.18] border-yellow-400/60"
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
                            className="pointer-events-auto w-4 h-4 accent-sky-600 m-0"
                          />
                        )}
                        <span className="flex-1 text-left flex items-center gap-1.5">
                          {region.name}
                          {region.feature.properties?.__optional && (
                            <span className="inline-flex items-center py-0.5 px-1.5 rounded-full bg-yellow-400/25 text-amber-700 text-[0.68rem] font-semibold uppercase tracking-wide">Optional</span>
                          )}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {revealed && remainingRequiredRegions.length === 0 && (
              <p className="mt-3 mb-0 text-[0.85rem] text-teal-700 text-center">No missed regions — amazing run!</p>
            )}
          </div>
        </div>

        <div className="absolute bottom-9 left-1/2 -translate-x-1/2 px-5 py-5 rounded-2xl bg-slate-900/85 backdrop-blur shadow-[0_18px_30px_rgba(2,6,23,0.35)] flex flex-col items-center gap-3 w-[min(460px,90%)] max-lg:w-[min(520px,90%)] max-lg:bottom-6">
          <p className="m-0 text-[0.95rem] text-sky-100 text-center">{mode.instructions}</p>
          {hoveredName && (
            <span className="text-[0.85rem] text-sky-200">
              Looking at: <strong className="text-amber-100">{hoveredName}</strong>
            </span>
          )}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              submitGuess();
            }}
            className="flex gap-2 w-full"
          >
            <label className="absolute w-px h-px p-0 -m-px overflow-hidden whitespace-nowrap border-0" htmlFor="guess" style={{clip: 'rect(0,0,0,0)'}}>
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
              className="flex-1 py-3 px-3.5 rounded-xl border-0 text-base bg-slate-100/95 text-slate-900 focus:outline focus:outline-[3px] focus:outline-sky-500/75"
            />
            <button type="submit" disabled={allCleared || isLoading} className="whitespace-nowrap bg-gradient-to-br from-sky-600 to-sky-500 border-0 text-white text-base font-semibold py-2 px-3.5 rounded-xl cursor-pointer transition-all hover:not(:disabled):-translate-y-px hover:not(:disabled):shadow-[0_10px_20px_rgba(14,165,233,0.3)] disabled:cursor-not-allowed disabled:opacity-60">
              Submit
            </button>
          </form>
          {feedback && <p className="m-0 text-[0.9rem] text-sky-200 text-center">{feedback}</p>}
        </div>
        {pendingReveal && (
          <div
            className="fixed inset-0 bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-8 z-20"
            role="presentation"
            onClick={handleRevealCancel}
          >
            <div
              className="bg-white rounded-2xl w-[min(420px,100%)] p-7 shadow-[0_24px_48px_rgba(15,23,42,0.25)] text-slate-900 flex flex-col gap-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="reveal-modal-title"
              onClick={(event) => event.stopPropagation()}
            >
              <h2 id="reveal-modal-title" className="m-0 text-[1.35rem]">Reveal this region?</h2>
              <p className="m-0 text-slate-700">
                Revealing will mark the answer as completed and introduce its
                name into your list. Are you sure you want to see it now?
              </p>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={handleRevealConfirm} className="bg-gradient-to-br from-sky-600 to-sky-500 border-0 text-white text-base font-semibold py-2 px-3.5 rounded-xl cursor-pointer transition-all hover:not(:disabled):-translate-y-px hover:not(:disabled):shadow-[0_10px_20px_rgba(14,165,233,0.3)] disabled:cursor-not-allowed disabled:opacity-60">
                  Reveal
                </button>
                <button
                  type="button"
                  className="bg-slate-200 text-slate-900 font-medium text-base py-2 px-3.5 rounded-xl cursor-pointer transition-all hover:not(:disabled):-translate-y-px hover:not(:disabled):shadow-[0_10px_20px_rgba(14,165,233,0.3)] disabled:cursor-not-allowed disabled:opacity-60"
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
