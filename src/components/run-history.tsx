import { ChevronDown, ChevronRight, History, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import ScrollFade from "./scroll-fade";
import { cardModes } from "../games/flags/modes";
import GAME_MODES, { mapName } from "../games/maps/modes";
import { describeBonus } from "../games/maps/progress";
import {
  compareRun,
  historyLimit,
  type Run,
} from "../games/shared/run-history";
import { formatTime } from "./timer-card";

const games = [
  ...GAME_MODES.map((m) => ({ id: m.id, label: mapName(m) })),
  ...cardModes,
];

const kinds = { timed: "Timed", practice: "Practice", retry: "Missed places" };
const date = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

function comparison(run: Run, older: Run[]) {
  const { previous, best } = compareRun(run, older);
  if (!previous || !best) {
    return {
      title:
        run.kind === "retry"
          ? "First try with this set"
          : "First " + kinds[run.kind].toLowerCase() + " run",
      detail: "Finish another to compare scores.",
    };
  }
  if (
    run.found === run.total &&
    previous.found === run.total &&
    previous.elapsedMs !== null &&
    best.elapsedMs !== null &&
    run.elapsedMs !== null
  ) {
    const delta =
      Math.floor(run.elapsedMs / 1000) - Math.floor(previous.elapsedMs / 1000);
    return {
      title:
        delta === 0
          ? "Same time as last run"
          : formatTime(Math.abs(delta) * 1000) +
            (delta < 0 ? " faster" : " slower") +
            " than last run",
      detail: `Last ${formatTime(previous.elapsedMs)} · Prior best ${formatTime(best.elapsedMs)}`,
    };
  }
  const delta = run.found - previous.found;
  const bestTime =
    best.found === best.total && best.elapsedMs !== null
      ? ` in ${formatTime(best.elapsedMs)}`
      : "";
  return {
    title:
      delta === 0
        ? "Matched your last score"
        : `${Math.abs(delta)} ${delta > 0 ? "more" : "fewer"} than last run`,
    detail: `Last ${previous.found}/${run.total} · Prior best ${best.found}/${run.total}${bestTime}`,
  };
}

function counts(run: Run) {
  // Older runs mixed revealed bonuses into the total. Keep their wording.
  if (run.bonusRevealed === undefined)
    return `${run.bonus} bonus · ${run.revealed} revealed`;
  const bonus = describeBonus({
    found: run.bonus,
    revealed: run.bonusRevealed,
  });
  return (
    `${run.revealed - run.bonusRevealed} revealed` + (bonus && " · " + bonus)
  );
}

export function RunComparison({
  run,
  runs,
  temporary,
  open,
}: {
  run: Run;
  runs: Run[];
  temporary: boolean;
  open: () => void;
}) {
  const index = runs.findIndex((r) => r.id === run.id);
  if (index < 0) return null;
  const { title, detail } = comparison(run, runs.slice(index + 1));
  return (
    <button
      className="run-comparison"
      onClick={open}
      aria-haspopup="dialog"
      title="View run history"
    >
      <History size={19} />
      <span>
        <strong>{title}</strong>
        <small>
          {temporary ? "Storage unavailable · This tab only" : detail}
        </small>
      </span>
      <ChevronRight size={16} />
    </button>
  );
}

type Props = {
  runs: Run[];
  initial?: Run;
  temporary: boolean;
  clear: () => boolean;
  close: () => void;
};

export default function RunHistory({
  runs,
  initial,
  temporary,
  clear,
  close,
}: Props) {
  const panel = useRef<HTMLDialogElement>(null);
  const [map, setMap] = useState(initial?.modeId ?? "");
  const [kind, setKind] = useState<string>(initial?.kind ?? "");
  const [page, setPage] = useState<"runs" | "confirmClear" | "clearFailed">(
    "runs",
  );
  const confirm = page !== "runs";
  const matches = runs.filter(
    (r) => (!map || r.modeId === map) && (!kind || r.kind === kind),
  );
  useEffect(() => {
    const dialog = panel.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      className="history"
      ref={panel}
      aria-labelledby="history-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === panel.current) close();
      }}
    >
      <div className="panel">
        <div className="panel-heading">
          <h2 id="history-title">
            {confirm ? "Clear all history?" : "Run history"}
          </h2>
          <button
            className="round-button"
            aria-label="Close history"
            onClick={close}
          >
            <X size={19} />
          </button>
        </div>
        {confirm ? (
          <>
            <p>
              This removes saved results for every game on this browser. Your
              current round stays as it is.
            </p>
            {page === "clearFailed" && (
              <p role="alert">
                Couldn’t clear saved results. Check browser storage access.
              </p>
            )}
            <div className="modal-actions">
              <button className="secondary" onClick={() => setPage("runs")}>
                Cancel
              </button>
              <button
                className="primary"
                onClick={() => {
                  if (clear()) close();
                  else setPage("clearFailed");
                }}
              >
                Clear all
              </button>
            </div>
          </>
        ) : !runs.length ? (
          <div className="history-empty">
            <History size={28} />
            <strong>No finished runs yet</strong>
            <p>
              Finish a round to see your score here. Your next run on the same
              game and mode will show how it compares.
            </p>
          </div>
        ) : (
          <>
            <div className="history-filters">
              <label>
                <select
                  aria-label="Filter by game"
                  value={map}
                  onChange={(e) => setMap(e.target.value)}
                >
                  <option value="">All games</option>
                  {games.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <ChevronDown size={15} />
              </label>
              <label>
                <select
                  aria-label="Filter by mode"
                  value={kind}
                  onChange={(e) => setKind(e.target.value)}
                >
                  <option value="">All modes</option>
                  {Object.entries(kinds).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <ChevronDown size={15} />
              </label>
            </div>
            {temporary && (
              <p role="status">
                Storage unavailable. New runs are kept in this tab only.
              </p>
            )}
            {!matches.length ? (
              <p>No runs for this map and mode yet.</p>
            ) : (
              <ScrollFade as="ol" className="runs" key={map + kind}>
                {matches.map((run, i) => {
                  const { title, detail } = comparison(
                    run,
                    matches.slice(i + 1),
                  );
                  return (
                    <li key={run.id}>
                      <details open={initial?.id === run.id}>
                        <summary>
                          <span>
                            {games.find((m) => m.id === run.modeId)?.label}
                          </span>
                          <strong>
                            {run.found}
                            <span> / {run.total}</span>
                          </strong>
                          <small>{date.format(run.finishedAt)}</small>
                          <small>
                            {run.elapsedMs === null
                              ? kinds[run.kind]
                              : formatTime(run.elapsedMs)}
                          </small>
                          <ChevronDown size={16} />
                        </summary>
                        <div className="run-info">
                          <progress
                            value={run.found}
                            max={run.total}
                            aria-label="Found"
                          />
                          <small>{counts(run)}</small>
                          <strong>{title}</strong>
                          <small>{detail}</small>
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ScrollFade>
            )}
            <div className="history-footer">
              <small>
                {temporary
                  ? "This tab only"
                  : `Up to ${historyLimit} runs on this browser`}
              </small>
              <button
                aria-label="Clear history"
                title="Clear history"
                onClick={() => setPage("confirmClear")}
              >
                <Trash2 size={17} />
              </button>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
