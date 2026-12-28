import { normalize } from "../shared/normalize";
import type { Delay, Delays } from "./advance";
import type { Card } from "./deck";

type Answer = { kind: "correct" | "wrong"; chosen: string };
type Feedback = { kind: "skip" } | Answer;
export type Notice = { feedback: Feedback; card: Card };

type Turn =
  | { status: "question"; typed: string; notice: Notice | null }
  | {
      status: "waiting";
      typed: string;
      feedback: Feedback;
      delay: Exclude<Delay, 0>;
    }
  | { status: "lastAnswer"; feedback: Answer };

export type Board = {
  cards: Card[];
  index: number;
  found: Set<string>;
  streak: number;
  turn: Turn;
};

export type TurnEvent =
  | { type: "type"; text: string }
  | { type: "submit"; chosen: string; delays: Delays }
  | { type: "skip"; delay: Delay }
  | { type: "advance" }
  | { type: "changeDelay"; delay: Delay }
  | { type: "dismiss"; notice: Notice };

export function initialBoard(cards: Card[]): Board {
  return {
    cards,
    index: 0,
    found: new Set(),
    streak: 0,
    turn: { status: "question", typed: "", notice: null },
  };
}

// A held answer counts before advancing. A held skip never counts.
export function attempts({ index, turn }: Board) {
  return (
    index + Number(turn.status !== "question" && turn.feedback.kind !== "skip")
  );
}

// Review, retries and saved results all use the same attempted prefix.
export function review(board: Board) {
  const attempted = board.cards.slice(0, attempts(board));
  return {
    attempted,
    missed: attempted.filter((card) => !board.found.has(card.id)),
  };
}

function advance(board: Board, feedback: Feedback, immediate: boolean): Board {
  const { cards, index } = board;
  const card = cards[index];
  const notice = immediate ? { card, feedback } : null;
  // The answered prefix stays fixed even when several flags are deferred.
  const skip = feedback.kind === "skip";
  return {
    ...board,
    cards: skip
      ? [...cards.slice(0, index), ...cards.slice(index + 1), card]
      : cards,
    index: skip ? index : index + 1,
    turn: { status: "question", typed: "", notice },
  };
}

function respond(
  board: Board,
  feedback: Feedback,
  delay: Delay,
  typed: string,
): Board {
  if (delay === 0) return advance(board, feedback, true);
  return { ...board, turn: { status: "waiting", feedback, delay, typed } };
}

export function transitionTurn(board: Board, event: TurnEvent): Board {
  const { cards, index, turn } = board;
  if (turn.status === "lastAnswer") return board;
  if (turn.status === "waiting") {
    if (event.type === "advance") return advance(board, turn.feedback, false);
    if (event.type === "changeDelay")
      return respond(board, turn.feedback, event.delay, turn.typed);
    return board;
  }
  const last = index === cards.length - 1;
  switch (event.type) {
    case "type":
      return { ...board, turn: { ...turn, typed: event.text } };
    case "dismiss":
      return turn.notice === event.notice
        ? { ...board, turn: { ...turn, notice: null } }
        : board;
    case "skip":
      return last ? board : respond(board, { kind: "skip" }, event.delay, "");
    case "submit": {
      const card = cards[index];
      const key = normalize(event.chosen);
      const correct =
        !!key && [card.name, ...card.aliases].some((n) => normalize(n) === key);
      const feedback: Answer = {
        kind: correct ? "correct" : "wrong",
        chosen: event.chosen,
      };
      const scored = {
        ...board,
        found: correct ? new Set(board.found).add(card.id) : board.found,
        streak: correct ? board.streak + 1 : 0,
      };
      return last
        ? { ...scored, turn: { status: "lastAnswer", feedback } }
        : respond(scored, feedback, event.delays[feedback.kind], turn.typed);
    }
    case "advance":
    case "changeDelay":
      return board;
  }
}
