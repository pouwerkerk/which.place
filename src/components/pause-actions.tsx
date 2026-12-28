import { Play } from "lucide-react";

type Props = {
  giveUp: () => void;
  resume: () => void;
};

export default function PauseActions({ giveUp, resume }: Props) {
  return (
    <div className="pause-actions">
      <button className="secondary" onClick={giveUp}>
        Give up
      </button>
      <button className="primary" aria-label="Resume round" onClick={resume}>
        <Play size={16} />
        <span>
          Resume<span> round</span>
        </span>
      </button>
    </div>
  );
}
