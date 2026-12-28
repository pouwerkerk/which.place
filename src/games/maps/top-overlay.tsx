import { useEffect, useRef, useState } from "react";
import ScrollFade from "../../components/scroll-fade";
import {
  BookOpen,
  Check,
  ChevronDown,
  Flag,
  Earth,
  Map,
  Timer,
} from "lucide-react";
import logo from "../../components/which-place.webp?url";
import GAME_MODES, { mapName } from "./modes";
import { flagRoutes, followInPage, home, href, mapRoutes } from "../../navigation/site";
import type { GameMode } from "../../types";

export function Brand({
  flags,
  switchGame,
}: {
  flags: boolean;
  switchGame?: () => void;
}) {
  const Icon = flags ? Earth : Flag;
  return (
    <>
      <img
        className="brand"
        src={logo}
        alt="which.place"
        width={128}
        height={64}
        draggable={false}
      />
      <a
        className="button game-link"
        href={href(flags ? home() : flagRoutes[0])}
        onClick={switchGame && ((event) => followInPage(event, switchGame))}
      >
        <Icon size={16} />
        {flags ? "Maps" : "Flags"}
      </a>
    </>
  );
}

type Props = {
  open: boolean;
  setOpen: (open: boolean) => void;
  switchGame: () => void;
  mode: GameMode;
  isLoading: boolean;
  practice: boolean;
  change: (mode: GameMode, practice: boolean) => void;
};

export default function TopOverlay({
  mode,
  open,
  setOpen,
  isLoading,
  switchGame,
  practice,
  change,
}: Props) {
  const [draft, setDraft] = useState(practice);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const panel = ref.current!;
    if (open) {
      setDraft(practice);
      panel.showModal();
    } else panel.close();
  }, [open, practice]);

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
        onClick={() => setOpen(true)}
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
          <ScrollFade className="maps">
            {GAME_MODES.map((item, i) => (
              <a
                key={item.id}
                className="button"
                href={href(mapRoutes[i])}
                onClick={(event) =>
                  followInPage(event, () => {
                    setOpen(false);
                    if (item !== mode || draft !== practice)
                      change(item, draft);
                  })
                }
                aria-current={item === mode ? "page" : undefined}
              >
                {item.revealNoun === "states" ? (
                  <Map size={18} />
                ) : (
                  <Earth size={18} />
                )}
                {mapName(item)}
                {item === mode && <Check size={17} />}
              </a>
            ))}
          </ScrollFade>
        </div>
      </dialog>
    </header>
  );
}
