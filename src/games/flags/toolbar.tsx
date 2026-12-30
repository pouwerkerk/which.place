import {
  CircleCheck,
  Flame,
  Keyboard,
  LayoutGrid,
  Mountain,
} from "lucide-react";
import { canPlayHard } from "./hard";
import { styles } from "./modes";
import type { FlagGame } from "./use-flag-game";

export default function FlagToolbar({
  settings,
  progress,
  change,
}: Pick<FlagGame, "settings" | "progress" | "change">) {
  const { game, style, hard, scope } = settings;
  const { found, streak, cards, attempted, missed } = progress;
  const played = attempted.length;
  return (
    <>
      <div className="flag-toolbar">
        <div
          className="segments"
          data-type={style === "Type"}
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
        {game === "flags" && canPlayHard(scope, style) && (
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
        aria-label={
          game === "capitals" ? "Capitals attempted" : "Flags attempted"
        }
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
    </>
  );
}
