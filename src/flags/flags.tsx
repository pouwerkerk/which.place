import { useEffect, useRef, useState } from "react";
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
import type { GameProps } from "../shell";
import {
  flagRoutes,
  followInPage,
  home,
  href,
  readSettings,
  type FlagRoute,
  type Settings as Shared,
} from "../site";
import TimerCard, {
  type Clock,
  formatTime,
  stop,
} from "../components/timer-card";
import { Brand } from "../components/top-overlay";
import ScrollFade from "../components/scroll-fade";
import PauseActions from "../components/pause-actions";
import Modal from "../components/modal";
import RunHistory, { RunComparison } from "../components/run-history";
import { scoreRun, type Run } from "../utils/run-history";
import { normalize } from "../utils/answers";
import { useRoundAnalytics } from "../utils/analytics";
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

type Feedback =
  { kind: "skip" } | { kind: "correct" | "wrong"; chosen: string };
type Notice = { feedback: Feedback; card: Card };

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
  const [cards, setCards] = useState(round.cards);
  const [clock, setClock] = useState<Clock>({ started: null, elapsed: 0 });
  const [index, setIndex] = useState(0);
  const target = cards[index];
  // The countdown button unmounts while the round is paused.
  const timeLeft = useRef(0);
  const [options, setOptions] = useState(() => choices(target, pool, hard));
  const [typed, setTyped] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const skipping = feedback?.kind === "skip";
  const answer = skipping ? null : feedback;
  const advanceMs = feedback ? milliseconds(delays[feedback.kind]) : 0;
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(
      () => setNotice(null),
      notice.feedback.kind === "wrong" ? 3500 : 2000,
    );
    return () => window.clearTimeout(timer);
  }, [notice]);
  const [found, setFound] = useState(new Set<string>());
  const [streak, setStreak] = useState(0);
  const [result, setResult] = useState<Run | null>(null);
  const [showHistory, setHistory] = useState(false);
  const [confirm, setConfirm] = useState<
    "finish" | "reset" | "maps" | "leave" | Settings | null
  >(null);
  const paused =
    !practice && clock.started === null && clock.elapsed > 0 && !result;
  const started =
    cards !== round.cards ||
    index > 0 ||
    !!feedback ||
    clock.started !== null ||
    paused ||
    !!typed;
  const match = style === "Match";
  const last = index === cards.length - 1;
  const played = index + Number(!!answer);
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
    if (started && !result) setConfirm(next);
    else if (next === "maps") switchGame();
    else start(next);
  }
  useEffect(() => {
    if (!pending) return;
    const leaves = pending.game !== "flags" || pending.scope !== scope;
    if (leaves && started && !result) setConfirm("leave");
    else settle(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending]);

  function finish(score = found, attempts = played) {
    const stopped = stop(clock);
    const reveals = new Set(
      cards
        .slice(0, attempts)
        .filter((c) => !score.has(c.id))
        .map((c) => c.id),
    );
    const run = scoreRun(
      flagModeId(scope, style, hard),
      cards,
      score,
      reveals,
      practice ? null : stopped.elapsed,
      retry,
    );
    if (!debug && attempts) history.record(run);
    analytics.finish(run, attempts === cards.length);
    setClock(stopped);
    setResult(run);
    setConfirm(null);
  }

  function begin() {
    analytics.start();
    if (!practice && clock.started === null)
      setClock({ elapsed: clock.elapsed, started: performance.now() });
  }

  function submit(chosen: string) {
    if (feedback || paused || result) return;
    const key = normalize(chosen);
    const correct =
      !!key &&
      [target.name, ...target.aliases].some((n) => normalize(n) === key);
    const score = correct ? new Set(found).add(target.id) : found;
    setFound(score);
    setStreak(correct ? streak + 1 : 0);
    const response: Feedback = { kind: correct ? "correct" : "wrong", chosen };
    if (last) {
      analytics.start();
      setFeedback(response);
      finish(score, cards.length);
    } else respond(response);
  }

  function skip() {
    if (feedback || last || paused || result) return;
    setTyped("");
    respond({ kind: "skip" });
  }

  function respond(response: Feedback) {
    begin();
    const delay = delays[response.kind];
    if (delay === 0) {
      moveImmediately(response);
    } else {
      setNotice(null);
      timeLeft.current = milliseconds(delay);
      setFeedback(response);
    }
  }

  function moveImmediately(response: Feedback) {
    setNotice({ feedback: response, card: target });
    moveOn(response.kind === "skip");
  }

  function next() {
    if (!feedback || last || paused || result) return;
    moveOn(skipping);
  }

  function moveOn(defer: boolean) {
    if (defer) {
      // Keep the answered prefix intact for scoring, reviews and retries.
      setCards([...cards.slice(0, index), ...cards.slice(index + 1), target]);
    } else {
      setIndex(index + 1);
    }
    setFeedback(null);
    if (match) setOptions(choices(cards[index + 1], pool, hard));
    setTyped("");
    input.current?.focus();
  }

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
        clock={clock}
        practice={practice}
        finished={!!result}
        toggle={() =>
          clock.started === null ? begin() : setClock(stop(clock))
        }
        reset={() =>
          started && !result ? setConfirm("reset") : start(settings)
        }
        finish={() => setConfirm("finish")}
        showHistory={() => setHistory(true)}
        advanceSettings={
          <AdvanceSettings
            delays={delays}
            changeDelay={(kind, delay) => {
              changeDelay(kind, delay);
              if (!result && feedback?.kind === kind) {
                if (delay === 0) moveImmediately(feedback);
                else timeLeft.current = milliseconds(delay);
              }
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
            <PauseActions giveUp={() => setConfirm("finish")} resume={begin} />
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
              {practice ? "" : " · " + formatTime(clock.elapsed)}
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
                  onChange={(e) => {
                    setTyped(e.target.value);
                    begin();
                  }}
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
                  onClick={() => setConfirm("finish")}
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
            confirm === "finish" || confirm === "reset" ? confirm : "switch"
          }
          cancel={() => {
            if (confirm === "leave") settle(false);
            setConfirm(null);
          }}
          confirm={() => {
            if (confirm === "leave") settle(true);
            else if (confirm === "finish") finish();
            else if (confirm === "reset")
              start(settings, retry ? cards : undefined);
            else if (confirm === "maps") switchGame();
            else start(confirm);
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
