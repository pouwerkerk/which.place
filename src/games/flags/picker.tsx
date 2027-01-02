import { useRef, useState } from "react";
import { Earth, ChevronDown } from "lucide-react";
import QuizPicker from "../../components/quiz-picker";
import { capitalRoutes, flagRoutes } from "../../navigation/site";
import { quizTitle } from "./modes";
import type { Settings, RoundProps } from "./use-flag-set";

export default function FlagPicker({
  round,
  finished,
  change,
}: {
  round: RoundProps["round"];
  finished: boolean;
  change: (settings: Settings) => void;
}) {
  const { game, scope, style, practice, retry } = round;
  const capitals = game === "capitals";
  const label = capitals ? "Choose capital set" : "Choose flag set";
  const picker = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(practice);
  return (
    <>
      <button
        className="mode-switch glass"
        aria-label={label}
        aria-description={scope.name + (practice ? ", practice" : ", timed")}
        aria-haspopup="dialog"
        onClick={() => {
          setDraft(practice);
          picker.current?.showModal();
        }}
      >
        <Earth className="map-icon" size={18} />
        <strong>
          {scope.id === "CA-provinces"
            ? "Canada · Provinces"
            : quizTitle(game, scope)}
        </strong>
        {practice && <span>{retry ? "Retry" : "Practice"}</span>}
        <ChevronDown size={16} />
      </button>
      <dialog
        className="picker"
        ref={picker}
        aria-label={label}
        onClick={(e) => {
          if (e.target === picker.current) picker.current.close();
        }}
      >
        <QuizPicker
          heading={capitals ? "Choose a capital quiz" : "Choose a flag quiz"}
          practice={draft}
          setPractice={setDraft}
          routes={capitals ? capitalRoutes : flagRoutes}
          current={scope.id === "CA-provinces" ? "canada" : scope.slug}
          choose={({ scope: item }) => {
            picker.current?.close();
            if (item !== scope || draft !== practice || retry || finished)
              change({
                game,
                scope: item,
                style,
                practice: draft,
                hard: round.hard,
              });
          }}
        />
      </dialog>
    </>
  );
}
