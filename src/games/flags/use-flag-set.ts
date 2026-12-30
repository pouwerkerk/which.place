import { useEffect, useState } from "react";
import type { GameProps } from "../../navigation/shell";
import { readSettings, type CardRoute } from "../../navigation/site";
import { type Card, deck, shuffle } from "./deck";
import { canPlayHard } from "./hard";
import type { CardGame, Scope, Style } from "./modes";
import { useAdvanceSettings } from "./advance";

export type Settings = {
  game: CardGame;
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
  const hard =
    settings.game === "flags" &&
    settings.hard &&
    canPlayHard(settings.scope, settings.style);
  const pool = deck(settings.scope, settings.game, hard);
  return {
    ...settings,
    hard,
    pool,
    cards: shuffle(retry ?? pool),
    retry: !!retry,
  };
}

export type FlagProps = GameProps & { route: CardRoute };

// A new set remounts the round. Timing preferences survive that boundary.
export function useFlagSet({ route, navigate, share }: FlagProps) {
  const preferences = useAdvanceSettings();
  const [round, setRound] = useState(() => {
    const { style, practice, hard = false } = readSettings();
    return {
      ...newRound({ ...route, style, practice, hard }),
      number: 0,
    };
  });
  const { scope, style, practice, retry, hard } = round;

  function start(settings: Settings, retry?: Card[]) {
    setRound({ ...newRound(settings, retry), number: round.number + 1 });
    if (settings.scope !== route.scope)
      navigate({ game: route.game, scope: settings.scope });
  }
  // Back or Forward chose a different region.
  useEffect(() => {
    if (route.scope !== scope) start({ ...route, style, practice, hard });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.scope]);
  useEffect(
    () => share({ style, hard, practice: practice && !retry }),
    [share, style, hard, practice, retry, route],
  );

  return { round, start, ...preferences };
}
export type RoundProps = GameProps & ReturnType<typeof useFlagSet>;
