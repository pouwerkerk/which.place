import { MouseEventHandler } from "react";
import { GameMode, GameRegion } from "../types";
import TimerCard from "./timer-card";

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
                  isRegionHighlighted(region.id) ? " region-toggle--active" : ""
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
  );
}

export default SideOverlay;
