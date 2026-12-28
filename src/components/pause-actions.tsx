import { Play, Square } from "lucide-react";

type Props = {
  giveUp: () => void;
  resume: () => void;
};

export default function PauseActions({ giveUp, resume }: Props) {
  return (
    <div className="pause-actions">
      <button className="secondary" onClick={giveUp}>
        <Square size={14} fill="currentColor" aria-hidden="true" />
        Give up
      </button>
      <button className="primary" aria-label="Resume round" onClick={resume}>
        <Play size={16} fill="currentColor" aria-hidden="true" />
        <span>
          Resume<span> round</span>
        </span>
      </button>
    </div>
  );
}
