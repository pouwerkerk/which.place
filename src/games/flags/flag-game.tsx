import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  CircleCheck,
  Earth,
  Flag,
  Flame,
  Keyboard,
  LayoutGrid,
  Mountain,
  RotateCcw,
  SkipForward,
  Timer,
  X,
} from "lucide-react";
import type { GameProps } from "../../navigation/shell";
import {
  flagRoutes,
  followInPage,
  home,
  href,
  readSettings,
  type FlagRoute,
  type Settings as Shared,
} from "../../navigation/site";
import TimerCard, { formatTime } from "../../components/timer-card";
import { useRound } from "../shared/use-round";
import {
  attempts,
  initialBoard,
  transitionTurn,
  type Notice,
  type TurnEvent,
} from "./turn";
import { Brand } from "../maps/top-overlay";
import ScrollFade from "../../components/scroll-fade";
import PauseActions from "../../components/pause-actions";
import Modal from "../../components/modal";
import RunHistory, { RunComparison } from "../../components/run-history";
import { normalize } from "../maps/answers";
import { useRoundAnalytics } from "../../analytics/analytics";
import { canPlayHard } from "./hard";
import { type Card, deck, shuffle, choices } from "./deck";
import {
  type Scope,
  type Style,
  flagModeId,
  flagTitle,
  scopes,
  styles,
} from "./modes";
import {
  AdvanceSettings,
  milliseconds,
  useAdvanceSettings,
  type Outcome,
} from "./advance";
import "./flags.css";

type Settings = {
  scope: Scope;
  style: Style;
  practice: boolean;
  hard: boolean;
};
type Confirmation =
  | { action: "finish" | "reset" | "maps" | "leave" }
  | { action: "switch"; settings: Settings };

type Round = Settings & {
  pool: Card[];
  cards: Card[];
  retry: boolean;
};

function newRound(settings: Settings, retry?: Card[]): Round {
  const hard = settings.hard && canPlayHard(settings.scope, settings.style);
  const pool = deck(settings.scope, hard);
  return {
    ...settings,
    hard,
    pool,
    cards: shuffle(retry ?? pool),
    retry: !!retry,
  };
}

export default function Flags({
  route,
  ...props
}: GameProps & { route: FlagRoute }) {
  const { navigate, share } = props;
  const preferences = useAdvanceSettings();
  const [round, setRound] = useState(() => {
    const { style, practice, hard = false }: Shared = readSettings();
    return {
      ...newRound({ scope: route.scope, style, practice, hard }),
      number: 0,
    };
  });
  const { scope, style, practice, retry, hard } = round;

  function start(settings: Settings, retry?: Card[]) {
    setRound({ ...newRound(settings, retry), number: round.number + 1 });
    if (settings.scope !== route.scope)
      navigate({ game: "flags", scope: settings.scope });
  }
  // Back or Forward chose a different flag set.
  useEffect(() => {
    if (route.scope !== scope)
      start({ scope: route.scope, style, practice, hard });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.scope]);
  useEffect(
    () => share({ style, hard, practice: practice && !retry }),
    [share, style, hard, practice, retry, route],
  );
  return (
    <FlagRound
      key={round.number}
      {...props}
      round={round}
      start={start}
      {...preferences}
    />
  );
}

type Props = GameProps &
  ReturnType<typeof useAdvanceSettings> & {
    round: Round & { number: number };
    start: (settings: Settings, retry?: Card[]) => void;
  };

function FlagRound({
  history,
  navigate,
  pending,
  settle,
  debug,
  round,
  start,
  delays,
  changeDelay,
}: Props) {
  const { scope, practice, style, pool, retry, hard } = round;
  const analytics = useRoundAnalytics(
    round.number,
    {
      game: "flags",
      region: scope.id,
      style,
      kind: retry ? "retry" : practice ? "practice" : "timed",
    },
    true,
  );
  const {
    begin,
    finish: finishRound,
    phase,
    started,
    paused,
    result,
    toggle,
  } = useRound(practice, analytics, history, debug);
  const [board, setBoard] = useState(() => initialBoard(round.cards));
  const { cards, index, turn, found, streak } = board;
  const target = cards[index];
  const match = style === "Match";
  const options = useMemo(
    () => (match ? choices(target, pool, hard) : []),
    [match, target, pool, hard],
  );
  const input = useRef<HTMLInputElement>(null);
  const typed = turn.status === "lastAnswer" ? "" : turn.typed;
  const notice = turn.status === "question" ? turn.notice : null;
  const feedback = turn.status === "question" ? null : turn.feedback;
  const skipping = feedback?.kind === "skip";
  const answer = skipping ? null : feedback;
  // The countdown unmounts during pause. Its remaining duration survives.
  const timeLeft = useRef(0);
  const advanceMs = turn.status === "waiting" ? milliseconds(turn.delay) : 0;
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(
      () =>
        setBoard((current) =>
          transitionTurn(current, { type: "dismiss", notice }),
        ),
      notice.feedback.kind === "wrong" ? 3500 : 2000,
    );
    return () => window.clearTimeout(timer);
  }, [notice]);
  const [showHistory, setHistory] = useState(false);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const last = index === cards.length - 1;
  const played = attempts(board);
  const attempted = cards.slice(0, played);
  const missed = attempted.filter((c) => !found.has(c.id));
  const noun =
    scope.id === "US"
      ? "state"
      : scope.id === "CA"
        ? "province or territory"
        : "country";
  const settings = { scope, style, practice, hard };

  const switchGame = () => navigate(home());

  function change(next: Settings | "maps") {
    if (started && !result)
      setConfirm(
        next === "maps"
          ? { action: "maps" }
          : { action: "switch", settings: next },
      );
    else if (next === "maps") switchGame();
    else start(next);
  }
  useEffect(() => {
    if (!pending) {
      setConfirm((current) => (current?.action === "leave" ? null : current));
      return;
    }
    const leaves = pending.game !== "flags" || pending.scope !== scope;
    if (leaves && started && !result) setConfirm({ action: "leave" });
    else settle(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending]);

  function finish(final = board) {
    const played = attempts(final);
    const missed = final.cards
      .slice(0, played)
      .filter((c) => !final.found.has(c.id));
    finishRound({
      modeId: flagModeId(scope, style, hard),
      regions: final.cards,
      guessed: final.found,
      assisted: new Set(missed.map((c) => c.id)),
      retry,
      completed: played === final.cards.length,
      record: played > 0,
    });
    setConfirm(null);
  }

  function send(event: TurnEvent) {
    if (result || (paused && event.type !== "changeDelay")) return;
    const updated = transitionTurn(board, event);
    if (updated === board) return;
    if (
      event.type === "submit" ||
      event.type === "type" ||
      event.type === "skip"
    )
      begin();
    setBoard(updated);
    if (updated.turn.status === "lastAnswer") finish(updated);
    else if (updated.turn.status === "waiting")
      timeLeft.current = milliseconds(updated.turn.delay);
    else if (event.type !== "type") input.current?.focus();
  }

  const submit = (chosen: string) => send({ type: "submit", chosen, delays });
  const skip = () => send({ type: "skip", delay: delays.skip });
  const next = () => send({ type: "advance" });

  useEffect(() => {
    if (!match && matchMedia("(pointer:fine)").matches && !paused && !result)
      input.current?.focus({ preventScroll: true });
  }, [match, paused, result]);

  useEffect(() => {
    if (result || paused) return;
    function key(event: KeyboardEvent) {
      if (
        event.repeat ||
        event.metaKey ||
        event.altKey ||
        event.ctrlKey ||
        event.isComposing ||
        document.querySelector("dialog[open]")
      )
        return;
      if (
        feedback &&
        event.key === "Enter" &&
        !(
          event.target instanceof HTMLButtonElement ||
          event.target instanceof HTMLAnchorElement
        )
      ) {
        event.preventDefault();
        next();
      } else if (match && /^[1-6]$/.test(event.key)) {
        submit(options[Number(event.key) - 1].name);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const status = answer?.kind === "correct" ? "Correct!" : "Not quite";

  return (
    <main className="app flags">
      <header>
        <Brand flags switchGame={() => change("maps")} />
        <FlagPicker round={round} finished={!!result} change={change} />
      </header>
      <TimerCard
        phase={phase}
        practice={practice}
        toggle={toggle}
        reset={() =>
          started && !result ? setConfirm({ action: "reset" }) : start(settings)
        }
        finish={() => setConfirm({ action: "finish" })}
        showHistory={() => setHistory(true)}
        advanceSettings={
          <AdvanceSettings
            delays={delays}
            changeDelay={(kind, delay) => {
              changeDelay(kind, delay);
              if (feedback?.kind === kind) send({ type: "changeDelay", delay });
            }}
          />
        }
        instructions={
          <>
            <p>
              In Match, pick the flag for the place shown. Click a flag or press
              its number. In Type, enter the place name and press Enter.
            </p>
            <p>
              Hard mode covers lettering on US state flags. In World Match, it
              puts similar flags side by side. Hard scores are saved separately.
            </p>
            <p>
              Skip sends the flag to the end of the round and keeps your streak.
              A wrong guess ends your streak and shows the correct answer.
            </p>
            <p>
              Round options lets you set a separate delay for correct answers,
              wrong answers and skips. Click the countdown or press Enter to
              continue early. Immediate shows a brief message while you play the
              next flag. Manual waits for Next.
            </p>
            <p>
              Use the flag set menu to switch regions or play without a clock.
              Finish to review your answers and retry missed flags.
            </p>
            <p>
              Flag artwork from{" "}
              <a
                href="https://github.com/johnmorrisdotca/hata"
                target="_blank"
                rel="noreferrer"
              >
                Hata
              </a>{" "}
              via Wikimedia Commons.{" "}
              <a
                href="https://commons.wikimedia.org/wiki/File:Flag_of_Oman.svg"
                target="_blank"
                rel="noreferrer"
              >
                Oman
              </a>{" "}
              ·{" "}
              <a
                href="https://www.oman.om/en/home-footer-level/faq/open-government-licence-oman"
                target="_blank"
                rel="noreferrer"
              >
                OGL-Om 1.0
              </a>
              .
            </p>
          </>
        }
      />
      <section className="flag-board">
        <div className="flag-toolbar">
          <div
            className="segments"
            data-type={!match}
            role="group"
            aria-label="How to play"
          >
            {styles.map((item) => (
              <button
                key={item}
                aria-pressed={item === style}
                onClick={() => {
                  if (item !== style) change({ ...settings, style: item });
                }}
              >
                {item === "Match" ? (
                  <LayoutGrid size={16} />
                ) : (
                  <Keyboard size={17} />
                )}
                {item}
              </button>
            ))}
          </div>
          {canPlayHard(scope, style) && (
            <button
              className="hard-toggle"
              aria-pressed={hard}
              title={
                scope.id === "US"
                  ? "Cover lettering on state flags"
                  : "Match similar flags"
              }
              onClick={() => change({ ...settings, hard: !hard })}
            >
              <Mountain size={17} />
              Hard
            </button>
          )}
          <div className="flag-stats">
            <span aria-label={found.size + " correct"}>
              <CircleCheck size={19} />
              {found.size} <small>/ {cards.length}</small>
            </span>
            <span aria-label={streak + " in a row"}>
              <Flame size={20} />
              {streak}
              <small>streak</small>
            </span>
          </div>
        </div>
        <div
          className="flag-progress"
          role="progressbar"
          aria-label="Flags attempted"
          aria-valuenow={played}
          aria-valuemax={cards.length}
          aria-valuetext={`${played} of ${cards.length} attempted, ${found.size} correct, ${missed.length} wrong`}
          style={{ gridTemplateColumns: `repeat(${cards.length}, 1fr)` }}
        >
          {attempted.map((card) => (
            <span
              key={card.id}
              className={found.has(card.id) ? "right" : "wrong"}
            />
          ))}
        </div>
        {paused ? (
          <div className="flag-end">
            <h2>Round paused</h2>
            <PauseActions
              giveUp={() => setConfirm({ action: "finish" })}
              resume={begin}
            />
          </div>
        ) : result ? (
          <div className="flag-end">
            <div className="flag-label">Round complete</div>
            <h2>
              {result.found} of {result.total} correct
            </h2>
            {last && answer && (
              <p role="status">
                Last flag · {target.name} · {status}
              </p>
            )}
            <p>
              {played} attempted
              {practice ? "" : " · " + formatTime(result.elapsedMs ?? 0)}
            </p>
            <div className="flag-actions">
              {!!missed.length && (
                <button
                  className="primary"
                  onClick={() => {
                    analytics.retry();
                    start({ ...settings, practice: true }, missed);
                  }}
                >
                  Retry {missed.length} missed
                </button>
              )}
              <button className="secondary" onClick={() => start(settings)}>
                <RotateCcw size={16} />
                Play again
              </button>
            </div>
            <RunComparison
              run={result}
              runs={history.runs}
              temporary={history.temporary}
              open={() => setHistory(true)}
            />
            <ScrollFade
              as="ol"
              className="flag-review"
              aria-label="Review answers"
            >
              {cards.map((card, i) => (
                <li key={card.id}>
                  <img src={card.image} loading="lazy" alt="" />
                  {card.name}
                  {found.has(card.id) ? (
                    <Check aria-label="Correct" size={18} />
                  ) : i < played ? (
                    <X aria-label="Missed" size={18} />
                  ) : (
                    <small>Unplayed</small>
                  )}
                </li>
              ))}
            </ScrollFade>
          </div>
        ) : (
          <>
            <div className="flag-prompt" aria-live="polite">
              <div className="flag-label">
                {match ? "Find the flag of" : "Name the " + noun}
              </div>
              {match ? (
                <h2 className={target.name.length > 20 ? "long" : ""}>
                  {target.name}
                </h2>
              ) : (
                <FlagArt
                  key={target.id}
                  card={target}
                  alt={"Flag " + (index + 1)}
                />
              )}
            </div>
            {match ? (
              <div className="flag-grid">
                {options.map((card, i) => {
                  const right = answer && card.id === target.id;
                  const wrong = !right && answer?.chosen === card.name;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      className={right ? "right" : wrong ? "wrong" : ""}
                      aria-label={answer ? card.name : "Flag " + (i + 1)}
                      disabled={!!feedback}
                      onClick={() => submit(card.name)}
                    >
                      <FlagArt card={card} />
                      {right ? <Check /> : wrong ? <X /> : <kbd>{i + 1}</kbd>}
                    </button>
                  );
                })}
              </div>
            ) : (
              <form
                className="flag-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (feedback) next();
                  else if (normalize(typed)) submit(typed.trim());
                }}
              >
                <input
                  ref={input}
                  aria-label={"Name the " + noun}
                  placeholder={"Type the " + noun + "…"}
                  autoComplete="off"
                  spellCheck={false}
                  autoCorrect="off"
                  data-1p-ignore="true"
                  value={typed}
                  readOnly={!!feedback}
                  onChange={(e) => send({ type: "type", text: e.target.value })}
                />
                <button
                  className="primary"
                  aria-label={feedback ? "Continue" : "Submit"}
                  disabled={!feedback && !normalize(typed)}
                >
                  <ArrowRight size={21} />
                </button>
              </form>
            )}
            <div
              className="flag-footer"
              data-instant={!feedback && Object.values(delays).includes(0)}
            >
              {notice && <FlagToast notice={notice} match={match} />}
              <span
                role="status"
                className={answer?.kind === "correct" ? "hit" : ""}
              >
                {skipping && "Saved for later"}
                {answer && (
                  <>
                    {status} · {target.name}
                    {match &&
                      answer.kind === "wrong" &&
                      " · You chose " + answer.chosen}
                  </>
                )}
              </span>
              {advanceMs > 0 ? (
                <AdvanceCountdown
                  key={advanceMs}
                  advanceMs={advanceMs}
                  advance={next}
                  timeLeft={timeLeft}
                />
              ) : feedback ? (
                <button className="primary" onClick={next}>
                  Next
                  <ArrowRight size={16} />
                </button>
              ) : last ? (
                <button
                  className="skip finish"
                  onClick={() => setConfirm({ action: "finish" })}
                >
                  Finish round
                  <Flag size={16} />
                </button>
              ) : (
                <button
                  className="skip"
                  onClick={skip}
                  title="Move this flag to the end of the round"
                >
                  Skip
                  <SkipForward size={16} />
                </button>
              )}
            </div>
          </>
        )}
      </section>
      {showHistory && (
        <RunHistory
          initial={result ?? undefined}
          runs={history.runs}
          temporary={history.temporary}
          clear={history.clear}
          close={() => setHistory(false)}
        />
      )}
      {confirm && (
        <Modal
          action={
            confirm.action === "maps" || confirm.action === "leave"
              ? "switch"
              : confirm.action
          }
          cancel={() => {
            if (confirm.action === "leave") settle(false);
            setConfirm(null);
          }}
          confirm={() => {
            if (confirm.action === "leave") {
              setConfirm(null);
              settle(true);
            } else if (confirm.action === "finish") finish();
            else if (confirm.action === "reset")
              start(settings, retry ? cards : undefined);
            else if (confirm.action === "maps") switchGame();
            else if (confirm.action === "switch") start(confirm.settings);
          }}
        />
      )}
    </main>
  );
}

function FlagToast({ notice, match }: { notice: Notice; match: boolean }) {
  const { feedback, card } = notice;
  const icons: Record<Outcome, typeof Check> = {
    correct: Check,
    wrong: X,
    skip: SkipForward,
  };
  const Icon = icons[feedback.kind];
  return (
    <div
      role="status"
      aria-atomic="true"
      className="flag-toast"
      data-kind={feedback.kind}
      key={card.id}
    >
      <Icon size={17} />
      {feedback.kind === "skip" ? (
        "Saved for later"
      ) : (
        <>
          <img alt="" src={card.image} />
          <div>
            <strong>
              {feedback.kind === "correct" ? "Correct" : "Not quite"} ·{" "}
              {card.name}
            </strong>
            {feedback.kind === "wrong" && (
              <small>
                {match ? "You chose " : "You typed "}
                {feedback.chosen}
              </small>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function AdvanceCountdown({
  advanceMs,
  advance,
  timeLeft,
}: {
  advanceMs: number;
  advance: () => void;
  timeLeft: React.MutableRefObject<number>;
}) {
  const [remaining, setRemaining] = useState(() => timeLeft.current);

  useEffect(() => {
    let previous = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const elapsed = now - previous;
      previous = now;
      if (document.querySelector("dialog[open]")) return;
      timeLeft.current -= elapsed;
      if (timeLeft.current <= 0) {
        window.clearInterval(timer);
        advance();
      } else setRemaining(timeLeft.current);
    }, 40);
    return () => window.clearInterval(timer);
  }, [advance, timeLeft]);

  const seconds = Math.ceil(remaining / 1000);
  return (
    <button
      className="primary advance"
      aria-label="Next"
      aria-description={`Advancing automatically in ${seconds} second${seconds === 1 ? "" : "s"}`}
      title="Go to the next flag now"
      onClick={advance}
    >
      <i
        aria-hidden="true"
        style={{ "--left": remaining / advanceMs } as React.CSSProperties}
      />
      Next in {seconds}s
    </button>
  );
}

function FlagArt({ card, alt = "" }: { card: Card; alt?: string }) {
  // Follow the transparent edges of Nepal and Ohio rather than their bounding boxes.
  const shaped = card.id === "NP" || card.id === "US-OH";
  return (
    <span
      className={shaped ? "flag-art shaped" : "flag-art"}
      style={{ "--ratio": card.aspect } as React.CSSProperties}
    >
      <img src={card.image} alt={alt} draggable={false} />
      <span
        className="flag-weave"
        style={shaped ? { maskImage: `url("${card.image}")` } : undefined}
      />
    </span>
  );
}

const sizes = scopes.map((scope) => deck(scope).length);

function FlagPicker({
  round,
  finished,
  change,
}: {
  round: Round;
  finished: boolean;
  change: (settings: Settings) => void;
}) {
  const { scope, style, practice, retry } = round;
  const picker = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(practice);
  return (
    <>
      <button
        className="mode-switch glass"
        aria-label="Choose flag set"
        aria-description={scope.name + (practice ? ", practice" : ", timed")}
        aria-haspopup="dialog"
        onClick={() => {
          setDraft(practice);
          picker.current?.showModal();
        }}
      >
        <Earth className="map-icon" size={18} />
        <strong>{flagTitle(scope)}</strong>
        {practice && <span>{retry ? "Retry" : "Practice"}</span>}
        <ChevronDown size={16} />
      </button>
      <dialog
        className="picker"
        ref={picker}
        aria-label="Choose flag set"
        onClick={(e) => {
          if (e.target === picker.current) picker.current.close();
        }}
      >
        <div className="panel">
          <div className="segments" data-practice={draft}>
            <button aria-pressed={!draft} onClick={() => setDraft(false)}>
              <Timer size={17} />
              Timed
            </button>
            <button aria-pressed={draft} onClick={() => setDraft(true)}>
              <BookOpen size={17} />
              Practice
            </button>
          </div>
          <p>
            {draft
              ? "Take your time without a clock."
              : "Your first guess starts the clock."}
          </p>
          <ScrollFade className="maps">
            {scopes.map((item, i) => (
              <a
                key={item.id}
                className="button"
                href={href(flagRoutes[i])}
                aria-current={item === scope ? "page" : undefined}
                onClick={(event) =>
                  followInPage(event, () => {
                    picker.current?.close();
                    if (
                      item !== scope ||
                      draft !== practice ||
                      retry ||
                      finished
                    )
                      change({
                        scope: item,
                        style,
                        practice: draft,
                        hard: round.hard,
                      });
                  })
                }
              >
                {item.id === "CA" || item.id === "US" ? (
                  <Flag size={18} />
                ) : (
                  <Earth size={18} />
                )}
                {item.id === "CA"
                  ? "Canada · Provinces & territories"
                  : item.name}
                <small>{sizes[i]}</small>
              </a>
            ))}
          </ScrollFade>
        </div>
      </dialog>
    </>
  );
}
