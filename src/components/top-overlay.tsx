import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Check,
  ChevronDown,
  Flag,
  Earth,
  Map,
  Timer,
} from "lucide-react";
import GAME_MODES from "../game-modes";
import type { GameMode } from "../types";

export const mapName = (mode: GameMode) =>
  mode.continent ?? (mode.revealNoun === "states" ? "US States" : "World");

export function Brand({
  flags,
  switchGame,
}: {
  flags: boolean;
  switchGame: () => void;
}) {
  const Icon = flags ? Earth : Flag;
  return (
    <>
      <h1 aria-label="which.place">
        <svg
          viewBox="0 0 40 40"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.65"
        >
          <g transform="rotate(-27 20 20)">
            <circle cx="20" cy="20" r="15.5" />
            <ellipse cx="20" cy="20" rx="7.3" ry="15.5" />
            <path d="M5 16q15 4 30 0M5 24q15-4 30 0" />
          </g>
          <circle
            cx="31"
            cy="9"
            r="4.8"
            fill="currentColor"
            stroke="#081424"
            strokeWidth="2.3"
          />
        </svg>
        which<span>.</span>place
      </h1>
      <button className="game-link" onClick={switchGame}>
        <Icon size={16} />
        {flags ? "Maps" : "Flags"}
      </button>
    </>
  );
}

type Props = {
  switchGame: () => void;
  mode: GameMode;
  isLoading: boolean;
  practice: boolean;
  change: (mode: GameMode, practice: boolean) => void;
};

export default function TopOverlay({
  mode,
  isLoading,
  switchGame,
  practice,
  change,
}: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(practice);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const panel = ref.current!;
    if (open) panel.showModal();
    else panel.close();
  }, [open]);

  return (
    <header>
      <Brand flags={false} switchGame={switchGame} />
      <button
        className="mode-switch glass"
        aria-label="Choose game"
        aria-description={`${mapName(mode)}, ${practice ? "Practice" : "Timed"}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={isLoading}
        onClick={() => {
          setDraft(practice);
          setOpen(true);
        }}
      >
        <Map size={18} className="map-icon" />
        <strong>{mapName(mode)}</strong>
        <span>{practice ? "Practice" : "Timed"}</span>
        <ChevronDown size={16} />
      </button>
      <dialog
        className="picker"
        ref={ref}
        aria-label="Choose game"
        onCancel={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === ref.current) setOpen(false);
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
            {draft !== practice
              ? "Choose a map below to start " +
                (draft ? "practicing." : "a timed round.")
              : draft
                ? "Explore with hints and no clock."
                : "Start the clock with your first answer."}
          </p>
          <div className="maps">
            {GAME_MODES.map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  setOpen(false);
                  if (item !== mode || draft !== practice) change(item, draft);
                }}
                aria-current={item === mode}
              >
                {item.revealNoun === "states" ? (
                  <Map size={18} />
                ) : (
                  <Earth size={18} />
                )}
                {mapName(item)}
                {item === mode && <Check size={17} />}
              </button>
            ))}
          </div>
        </div>
      </dialog>
    </header>
  );
}
