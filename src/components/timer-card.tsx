import type { QuizView } from "../types";
import {
  Ellipsis,
  Globe,
  List,
  Map,
  Flag,
  Landmark,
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
import { analyticsAvailable } from "../analytics/analytics";
import AnalyticsSetting from "../analytics/analytics-setting";
import { elapsedAt, type Phase } from "../games/shared/round";
import type { LeaveSetting } from "../games/shared/use-leave-pause";

export function formatTime(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return [Math.floor(seconds / 60), seconds % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

const views = [
  ["globe", "Globe", Globe],
  ["flat", "Flat map", Map],
  ["list", "List", List],
] as const;

type Props = {
  showHistory: () => void;
  chooseMap?: () => void;
  chooseFlags?: () => void;
  chooseCapitals?: () => void;
  view?: QuizView;
  changeView?: (view: QuizView) => void;
  instructions?: React.ReactNode;
  advanceSettings?: React.ReactNode;
  phase: Phase;
  practice: boolean;
  leaveSetting: LeaveSetting;
  toggle: () => void;
  reset: () => void;
  finish: () => void;
};

export default function TimerCard({
  showHistory,
  chooseMap,
  chooseFlags,
  chooseCapitals,
  instructions,
  advanceSettings,
  view,
  changeView,
  phase,
  practice,
  leaveSetting,
  toggle,
  reset,
  finish,
}: Props) {
  const running = phase.status === "running";
  const finished = phase.status === "finished";
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(performance.now()), 200);
    return () => clearInterval(timer);
  }, [running]);
  const elapsed = elapsedAt(phase, now);
  const menu = useRef<HTMLDialogElement>(null);
  const [section, setSection] = useState<"help" | "advance" | null>(null);
  const help = section === "help";
  const expanded = section === "advance";
  const label = running
    ? "Pause"
    : phase.status === "paused"
      ? "Resume"
      : "Start";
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
                    Names count immediately. Keep typing to complete a longer
                    name, like Nigeria after Niger.
                  </p>
                  {view === "list" ? (
                    <p>
                      Fill the blanks in any order. The list follows each new
                      answer. Select a blank for a clue or use the arrows by
                      your score to browse missing places alphabetically.
                    </p>
                  ) : (
                    <p>
                      Drag to move and pinch or scroll to zoom. Select a place
                      for a clue. Use the arrows beside your score to move west
                      or east through places you still need to name.
                    </p>
                  )}
                  <p>
                    Reveals are counted separately. Open your score to revisit
                    places. Finish the round to practice just the ones you
                    missed.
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
                    data-view={view}
                  >
                    {views.map(([option, name, Icon]) => (
                      <button
                        key={option}
                        aria-pressed={view === option}
                        onClick={() => {
                          menu.current?.close();
                          changeView(option);
                        }}
                      >
                        <Icon size={17} />
                        {name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {chooseMap && chooseFlags && chooseCapitals && (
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
                  <button
                    className="mobile-nav"
                    onClick={() => {
                      menu.current?.close();
                      chooseCapitals();
                    }}
                  >
                    <Landmark size={18} />
                    Play capitals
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
              <label className="leave-setting">
                Pause when I leave
                <input
                  type="checkbox"
                  checked={leaveSetting.enabled}
                  onChange={(e) => leaveSetting.change(e.currentTarget.checked)}
                />
              </label>
              {analyticsAvailable && <AnalyticsSetting />}
            </ScrollFade>
          )}
        </div>
      </dialog>
    </section>
  );
}
