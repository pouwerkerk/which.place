import { useEffect, useRef, useState } from "react";
import QuizPicker from "../../components/quiz-picker";
import { ChevronDown, List, Map } from "lucide-react";
import { Brand } from "../../components/brand";
import { mapName } from "./modes";
import { mapRoutes, type Route } from "../../navigation/site";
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
      <Brand
        game="maps"
        region={mode.slug}
        practice={practice}
        follow={switchGame}
      />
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
        <QuizPicker
          heading="Choose a map quiz"
          practice={draft}
          setPractice={setDraft}
          routes={mapRoutes}
          current={mode.slug}
          choose={({ mode: item }) => {
            setOpen(false);
            if (item !== mode || draft !== practice) change(item, draft);
          }}
        />
      </dialog>
    </header>
  );
}
