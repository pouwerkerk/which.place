import type { MapView } from "../types";
import {
  Ellipsis,
  Globe,
  Map,
  Flag,
  Pause,
  Play,
  RotateCcw,
  X,
  CircleHelp,
  History,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

export type Clock = { elapsed: number; started: number | null };

export function stop(clock: Clock): Clock {
  return {
    elapsed:
      clock.elapsed +
      (clock.started === null ? 0 : performance.now() - clock.started),
    started: null,
  };
}

export function formatTime(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return [Math.floor(seconds / 60), seconds % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

type Props = {
  showHistory: () => void;
  view: MapView;
  changeView: (view: MapView) => void;
  clock: Clock;
  practice: boolean;
  finished: boolean;
  toggle: () => void;
  reset: () => void;
  finish: () => void;
};

export default function TimerCard({
  showHistory,
  view,
  changeView,
  clock,
  practice,
  finished,
  toggle,
  reset,
  finish,
}: Props) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (clock.started === null) return;
    const timer = setInterval(() => setNow(performance.now()), 200);
    return () => clearInterval(timer);
  }, [clock.started]);
  const elapsed =
    clock.elapsed +
    (clock.started === null ? 0 : Math.max(0, now - clock.started));
  const menu = useRef<HTMLDialogElement>(null);
  const [help, setHelp] = useState(false);
  const running = clock.started !== null;
  const label = running ? "Pause" : clock.elapsed ? "Resume" : "Start";
  return (
    <section className="round-tools">
      {!practice && <span className="time">{formatTime(elapsed)}</span>}
      {!practice && !finished && (
        <button
          className="round-button glass"
          aria-label={label}
          title={label}
          onClick={toggle}
        >
          <span key={label}>
            {running ? (
              <Pause size={15} fill="currentColor" />
            ) : (
              <Play size={15} fill="currentColor" />
            )}
          </span>
        </button>
      )}
      <button
        className="round-button glass"
        aria-label="Round options"
        title="Round options"
        onClick={() => {
          setHelp(false);
          menu.current?.showModal();
        }}
      >
        <Ellipsis size={21} />
      </button>
      <dialog
        className="options"
        ref={menu}
        aria-label="Round options"
        onClick={(e) => {
          if (e.target === menu.current) menu.current.close();
        }}
      >
        <div className="panel">
          <div className="panel-heading">
            <h2>{help ? "How to play" : "Round options"}</h2>
            <button
              className="round-button"
              aria-label="Close"
              onClick={() => menu.current?.close()}
            >
              <X size={18} />
            </button>
          </div>
          {help ? (
            <div className="help">
              <p>
                Type a name to mark it on Earth. If the name could be longer,
                press Enter to accept it.
              </p>
              <p>
                Drag with one finger to move. Pinch or use the mouse wheel to
                zoom. Select a place for a clue. Reveals are counted separately.
              </p>
              <p>
                Open your score to revisit places. Finish the round to practice
                just the ones you missed.
              </p>
              <button className="primary" onClick={() => menu.current?.close()}>
                Got it
              </button>
            </div>
          ) : (
            <>
              <div className="view-setting">
                <strong id="view-label">Map view</strong>
                <div
                  className="segments"
                  role="group"
                  aria-labelledby="view-label"
                  data-flat={view === "flat"}
                >
                  {(["globe", "flat"] as const).map((option) => (
                    <button
                      key={option}
                      aria-pressed={view === option}
                      onClick={() => {
                        menu.current?.close();
                        changeView(option);
                      }}
                    >
                      {option === "globe" ? (
                        <Globe size={17} />
                      ) : (
                        <Map size={17} />
                      )}
                      {option === "globe" ? "Globe" : "Flat map"}
                    </button>
                  ))}
                </div>
              </div>
              <button
                aria-haspopup="dialog"
                onClick={() => {
                  menu.current?.close();
                  showHistory();
                }}
              >
                <History size={18} />
                Run history
              </button>
              <button onClick={() => setHelp(true)}>
                <CircleHelp size={18} />
                How to play
              </button>
              <button
                onClick={() => {
                  menu.current?.close();
                  reset();
                }}
              >
                <RotateCcw size={18} />
                {finished ? "Play again" : "Reset"}
              </button>
              {!finished && (
                <button
                  onClick={() => {
                    menu.current?.close();
                    finish();
                  }}
                >
                  <Flag size={18} />
                  Finish &amp; show answers
                </button>
              )}
            </>
          )}
        </div>
      </dialog>
    </section>
  );
}
