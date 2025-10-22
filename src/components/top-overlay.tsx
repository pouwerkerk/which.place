import { ChangeEventHandler } from "react";
import GAME_MODES from "../game-modes";
import { GameMode } from "../types";

type TopOverlayProps = {
  mode: GameMode;
  isLoading: boolean;
  handleModeChange: ChangeEventHandler<HTMLSelectElement>;
};

function TopOverlay({ mode, isLoading, handleModeChange }: TopOverlayProps) {
  return (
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
  );
}

export default TopOverlay;
