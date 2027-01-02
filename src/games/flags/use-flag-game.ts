import { useEffect, useMemo, useRef, useState } from "react";
import { useGameDialog } from "../../navigation/use-game-dialog";
import { useRound } from "../shared/use-round";
import { useRoundAnalytics } from "../../analytics/analytics";
import {
  type Board,
  initialBoard,
  review,
  transitionTurn,
  type TurnEvent,
} from "./turn";
import { bonusDeck, choices, shuffle } from "./deck";
import { cardModeId } from "./modes";
import { milliseconds, type Outcome, type Delay } from "./advance";
import type { Settings, RoundProps } from "./use-flag-set";

type Confirmation =
  { action: "finish" | "reset" } | { action: "switch"; next: Settings };

export function useFlagGame(props: RoundProps) {
  const { history, debug, round, start, delays, changeDelay } = props;
  const { game, scope, practice, style, pool, retry, hard } = round;
  const analytics = useRoundAnalytics(
    round.number,
    {
      game,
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
    away,
    leaveSetting,
    result,
    toggle,
  } = useRound(practice, analytics, history, debug);
  const [main, setMain] = useState(() => initialBoard(round.cards));
  // The finished round stays mounted. Bonus answers never enter its clock,
  // history, analytics, or missed-card retry.
  const extras = useMemo(() => bonusDeck(scope, game), [scope, game]);
  const [bonus, setBonus] = useState<Board | null>(null);
  const playingBonus = !!bonus && bonus.turn.status !== "lastAnswer";
  const board = playingBonus ? bonus : main;
  const choicePool = playingBonus ? extras : pool;
  const { cards, index, turn, found, streak } = board;
  const target = cards[index];
  const match = style === "Match";
  const options = useMemo(
    () => (match ? choices(target, choicePool, hard && !playingBonus) : []),
    [match, target, choicePool, hard, playingBonus],
  );
  const input = useRef<HTMLInputElement>(null);
  const notice = turn.status === "question" ? turn.notice : null;
  // The countdown unmounts during pause. Its remaining duration survives.
  const timeLeft = useRef(0);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(
      () =>
        playingBonus
          ? setBonus(
              (current) =>
                current && transitionTurn(current, { type: "dismiss", notice }),
            )
          : setMain((current) =>
              transitionTurn(current, { type: "dismiss", notice }),
            ),
      notice.feedback.kind === "wrong" ? 3500 : 2000,
    );
    return () => window.clearTimeout(timer);
  }, [notice, playingBonus]);

  const settings = { game, scope, style, practice, hard };
  const active = started && !result;
  const { ask, dialog } = useGameDialog<Confirmation>(
    props,
    active,
    (route) => route.game !== game || route.scope !== scope,
    (request) => {
      switch (request.action) {
        case "finish":
          return finish();
        case "reset":
          return start(settings, retry ? cards : undefined);
        case "switch":
          return start(request.next);
      }
    },
  );
  function change(next: Settings) {
    if (active) ask({ action: "switch", next });
    else start(next);
  }
  function finish(final = board) {
    const { attempted, missed } = review(final);
    const played = attempted.length;
    finishRound({
      modeId: cardModeId(game, scope, style, hard),
      regions: final.cards,
      guessed: final.found,
      assisted: new Set(missed.map((c) => c.id)),
      retry,
      completed: played === final.cards.length,
      record: played > 0,
    });
  }
  function send(event: TurnEvent) {
    if ((result && !playingBonus) || (paused && event.type !== "changeDelay"))
      return;
    const updated = transitionTurn(board, event);
    if (updated === board) return;
    if (playingBonus) setBonus(updated);
    else {
      setMain(updated);
      if (
        event.type === "submit" ||
        event.type === "type" ||
        event.type === "skip"
      )
        begin();
      if (updated.turn.status === "lastAnswer") finish(updated);
    }
    if (updated.turn.status === "waiting")
      timeLeft.current = milliseconds(updated.turn.delay);
    else if (event.type !== "type") input.current?.focus();
  }

  const { attempted, missed } = review(board);
  const requestFinish = () =>
    playingBonus ? setBonus(null) : ask({ action: "finish" });
  return {
    phase,
    playingBonus,
    bonus,
    playBonus:
      result &&
      !retry &&
      !bonus &&
      extras.length &&
      attempted.length === cards.length
        ? () => setBonus(initialBoard(shuffle(extras)))
        : undefined,
    bonusCount: extras.length,
    result,
    paused,
    away,
    leaveSetting,
    toggle,
    resume: begin,
    dialog,
    settings,
    change,
    requestFinish,
    reset: () => (active ? ask({ action: "reset" }) : start(settings)),
    playAgain: () => start(settings),
    retryMissed() {
      analytics.retry();
      start({ ...settings, practice: true }, missed);
    },
    setDelay(kind: Outcome, delay: Delay) {
      changeDelay(kind, delay);
      if (turn.status === "waiting" && turn.feedback.kind === kind)
        send({ type: "changeDelay", delay });
    },
    progress: { cards, found, streak, attempted, missed },
    question: {
      playingBonus,
      input,
      target,
      index,
      match,
      options,
      turn,
      timeLeft,
      last: index === cards.length - 1,
      instant: Object.values(delays).includes(0),
      submit: (chosen: string) => send({ type: "submit", chosen, delays }),
      edit: (text: string) => send({ type: "type", text }),
      skip: () => send({ type: "skip", delay: delays.skip }),
      next: () => send({ type: "advance" }),
      requestFinish,
    },
  };
}
export type FlagGame = ReturnType<typeof useFlagGame>;
