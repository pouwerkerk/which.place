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
  Timer,
  ChevronDown,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import ScrollFade from "./scroll-fade";
import { analyticsAvailable } from "../utils/analytics";
import AnalyticsSetting from "./analytics-setting";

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
  chooseMap?: () => void;
  chooseFlags?: () => void;
  view?: MapView;
  changeView?: (view: MapView) => void;
  instructions?: React.ReactNode;
  advanceSettings?: React.ReactNode;
  clock: Clock;
  practice: boolean;
  finished: boolean;
  toggle: () => void;
  reset: () => void;
  finish: () => void;
};

export default function TimerCard({
  showHistory,
  chooseMap,
  chooseFlags,
  instructions,
  advanceSettings,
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
  const [section, setSection] = useState<"help" | "advance" | null>(null);
  const help = section === "help";
  const expanded = section === "advance";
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
          setSection(null);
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
              {instructions ?? (
                <>
                  <p>
                    Names count automatically. If a name could be longer, pause
                    briefly or press Enter to confirm it.
                  </p>
                  <p>
                    Drag with one finger to move. Pinch or use the mouse wheel
                    to zoom. Select a place for a clue. Reveals are counted
                    separately.
                  </p>
                  <p>
                    Open your score to revisit places. Finish the round to
                    practice just the ones you missed.
                  </p>
                </>
              )}
              <button className="primary" onClick={() => menu.current?.close()}>
                Got it
              </button>
            </div>
          ) : (
            <ScrollFade className="option-list">
              {advanceSettings && (
                <>
                  <button
                    className="advance-toggle"
                    aria-expanded={expanded}
                    onClick={() => setSection(expanded ? null : "advance")}
                  >
                    <Timer size={18} />
                    Auto-advance
                    <ChevronDown size={16} />
                  </button>
                  {expanded && advanceSettings}
                </>
              )}
              {changeView && (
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
              )}
              {chooseMap && chooseFlags && (
                <>
                  <button
                    className="mobile-nav"
                    aria-haspopup="dialog"
                    onClick={() => {
                      menu.current?.close();
                      chooseMap();
                    }}
                  >
                    <Map size={18} />
                    Choose map
                  </button>
                  <button
                    className="mobile-nav"
                    onClick={() => {
                      menu.current?.close();
                      chooseFlags();
                    }}
                  >
                    <Flag size={18} />
                    Play flags
                  </button>
                </>
              )}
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
              <button onClick={() => setSection("help")}>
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
              {analyticsAvailable && <AnalyticsSetting />}
            </ScrollFade>
          )}
        </div>
      </dialog>
    </section>
  );
}
