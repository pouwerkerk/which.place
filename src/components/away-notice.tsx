import { useEffect, useRef } from "react";
import { Pause, Play } from "lucide-react";

export default function AwayNotice({ resume }: { resume: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const focused = useRef(-Infinity);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    const focus = () => {
      focused.current = performance.now();
    };
    window.addEventListener("focus", focus);
    return () => {
      window.removeEventListener("focus", focus);
      dialog.close();
    };
  }, []);
  const close = () => ref.current?.close();
  return (
    <dialog
      ref={ref}
      className="away"
      aria-labelledby="away-title"
      aria-describedby="away-reason"
      onClose={() => {
        // The button, Escape and the backdrop all end here.
        if (!ref.current?.open) resume();
      }}
      onClick={(e) => {
        // The click that brings the window back must not restart the clock.
        if (
          e.target === ref.current &&
          performance.now() - focused.current > 300
        )
          close();
      }}
    >
      <div className="panel confirm">
        <Pause size={24} />
        <h2 id="away-title">Round paused</h2>
        <p id="away-reason">
          The clock stopped when you left. You can turn this off in Round
          options.
        </p>
        <div className="modal-actions">
          <button className="primary" onClick={close}>
            <Play size={16} fill="currentColor" aria-hidden="true" />
            Resume round
          </button>
        </div>
      </div>
    </dialog>
  );
}
