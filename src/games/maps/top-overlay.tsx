import { useEffect, useRef, useState } from "react";
import ScrollFade from "../../components/scroll-fade";
import {
  BookOpen,
  Check,
  ChevronDown,
  Earth,
  List,
  Map,
  Timer,
} from "lucide-react";
import { Brand } from "../../components/brand";
import GAME_MODES, { mapName } from "./modes";
import {
  followInPage,
  href,
  mapRoutes,
  type Route,
} from "../../navigation/site";
import type { GameMode } from "../../types";

type Props = {
  open: boolean;
  setOpen: (open: boolean) => void;
  switchGame: (route: Route) => void;
  mode: GameMode;
  list: boolean;
  isLoading: boolean;
  practice: boolean;
  change: (mode: GameMode, practice: boolean) => void;
};

export default function TopOverlay({
  mode,
  list,
  open,
  setOpen,
  isLoading,
  switchGame,
  practice,
  change,
}: Props) {
  const ViewIcon = list ? List : Map;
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
      <Brand game="maps" follow={switchGame} />
      <button
        className="mode-switch glass"
        aria-label="Choose game"
        aria-description={`${mapName(mode)}, ${practice ? "Practice" : "Timed"}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={isLoading}
        onClick={() => setOpen(true)}
      >
        <ViewIcon size={18} className="map-icon" />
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
              ? "Choose a quiz below to start " +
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
                {item.listOnly ? (
                  <List size={18} />
                ) : item.revealNoun === "states" ? (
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
