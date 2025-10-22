import { GameMode } from "../types";

type GuessOverlayProps = {
  mode: GameMode;
  hoveredName: string | null;

  guess: string;
  handleGuessChange: Function;
  submitGuess: Function;

  allCleared: boolean;
  isLoading: boolean;

  feedback: string | null;
};

function GuessOverlay({
  mode,
  hoveredName,
  guess,
  handleGuessChange,
  submitGuess,
  allCleared,
  isLoading,
  feedback,
}: GuessOverlayProps) {
  return (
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
  );
}

export default GuessOverlay;
