import { MouseEventHandler } from "react";
import { GameMode, GameRegion } from "../types";
import TimerCard from "./timer-card";
import ProgressCard from "./progress-card";

type SideOverlayProps = {
  secondsElapsed: number;
  isRunning: boolean;
  setIsRunning: Function;
  isLoading: boolean;
  allCleared: boolean;
  handleReset: MouseEventHandler<HTMLButtonElement>;

  completedDisplayCount: number;
  progressTotal: number;
  remainingRequiredCount: number;
  completedRegions: GameRegion[];
  remainingRequiredRegions: GameRegion[];

  revealed: boolean;
  handleReveal: MouseEventHandler<HTMLButtonElement>;
  guessedIds: Set<string>;

  isRegionHighlighted: Function;
  focusRegion: Function;
  setHoveredId: Function;
  handleToggleRegion: Function;

  mode: GameMode;
  debugMode: boolean;
};

function SideOverlay({
  secondsElapsed,
  isRunning,
  setIsRunning,
  isLoading,
  allCleared,
  handleReset,
  completedDisplayCount,
  progressTotal,
  remainingRequiredCount,
  completedRegions,
  remainingRequiredRegions,
  revealed,
  handleReveal,
  guessedIds,
  isRegionHighlighted,
  focusRegion,
  setHoveredId,
  handleToggleRegion,
  mode,
  debugMode,
}: SideOverlayProps) {
  return (
    <div className="side-overlay">
      <TimerCard
        secondsElapsed={secondsElapsed}
        isRunning={isRunning}
        setIsRunning={setIsRunning}
        allCleared={allCleared}
        isLoading={isLoading}
        handleReset={handleReset}
      />

      <ProgressCard
        allCleared={allCleared}
        isLoading={isLoading}
        completedDisplayCount={completedDisplayCount}
        progressTotal={progressTotal}
        remainingRequiredCount={remainingRequiredCount}
        completedRegions={completedRegions}
        remainingRequiredRegions={remainingRequiredRegions}
        revealed={revealed}
        handleReveal={handleReveal}
        guessedIds={guessedIds}
        isRegionHighlighted={isRegionHighlighted}
        focusRegion={focusRegion}
        setHoveredId={setHoveredId}
        handleToggleRegion={handleToggleRegion}
        mode={mode}
        debugMode={debugMode}
      />
    </div>
  );
}

export default SideOverlay;
