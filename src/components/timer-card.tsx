import { MouseEventHandler } from "react";

const secondsToClock = (seconds: number) => {
  const mins = Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0");
  const secs = (seconds % 60).toString().padStart(2, "0");
  return `${mins}:${secs}`;
};

type TimerCardProps = {
  secondsElapsed: number;

  isRunning: boolean;
  setIsRunning: Function;

  allCleared: boolean;
  isLoading: boolean;

  handleReset: MouseEventHandler<HTMLButtonElement>;
};

function TimerCard({
  secondsElapsed,
  isRunning,
  setIsRunning,
  allCleared,
  isLoading,
  handleReset,
}: TimerCardProps) {
  return (
    <div className="timer-card">
      <span className="label">Timer</span>
      <strong className="time">{secondsToClock(secondsElapsed)}</strong>
      <div className="timer-actions">
        <button
          type="button"
          onClick={() => setIsRunning((prev: any) => !prev)}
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
  );
}

export default TimerCard;
