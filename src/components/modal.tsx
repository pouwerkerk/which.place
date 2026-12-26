import { useEffect, useRef } from "react";
import { Eye, Flag, RefreshCw } from "lucide-react";

type ModalProps = {
  action: "finish" | "reveal" | "reset" | "switch";
  confirm: () => void;
  cancel: () => void;
};

const actions = {
  finish: [
    Flag,
    "Finish this round?",
    "See your score and practice the places you missed.",
    "Finish",
  ],
  reveal: [
    Eye,
    "Reveal this place?",
    "It will be marked as revealed and won’t count toward your score.",
    "Reveal",
  ],
  reset: [
    RefreshCw,
    "Start over?",
    "This clears your answers and resets the clock.",
    "Reset round",
  ],
  switch: [
    RefreshCw,
    "Change game?",
    "Your current answers will be cleared when the new round starts.",
    "Change game",
  ],
} as const;

export default function Modal({ action, confirm, cancel }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const [Icon, title, description, button] = actions[action];
  return (
    <dialog
      ref={ref}
      aria-labelledby="confirm-title"
      onCancel={cancel}
      onClick={(e) => {
        if (e.target === ref.current) cancel();
      }}
    >
      <div className="panel confirm">
        <Icon size={24} />
        <h2 id="confirm-title">{title}</h2>
        <p>{description}</p>
        <div className="modal-actions">
          <button className="secondary" onClick={cancel}>
            Cancel
          </button>
          <button className="primary" onClick={confirm}>
            {button}
          </button>
        </div>
      </div>
    </dialog>
  );
}
