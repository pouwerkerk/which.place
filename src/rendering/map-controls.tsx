import { LocateFixed, Minus, Plus } from "lucide-react";

type Props = {
  reset: () => void;
  zoom: (factor: number) => void;
};

export default function MapControls({ reset, zoom }: Props) {
  return (
    <div className="zoom-controls" role="group" aria-label="Map controls">
      <button aria-label="Reset view" title="Reset view" onClick={reset}>
        <LocateFixed size={19} />
      </button>
      <i />
      <button
        aria-label="Zoom out"
        title="Zoom out"
        onClick={() => zoom(1 / 0.65)}
      >
        <Minus size={19} />
      </button>
      <button aria-label="Zoom in" title="Zoom in" onClick={() => zoom(0.65)}>
        <Plus size={19} />
      </button>
    </div>
  );
}
