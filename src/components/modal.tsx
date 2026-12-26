import { MouseEventHandler } from "react";

type ModalProps = {
  handleRevealConfirm: MouseEventHandler<HTMLButtonElement>;
  handleRevealCancel: MouseEventHandler<HTMLButtonElement | HTMLDivElement>;
};
function Modal({ handleRevealConfirm, handleRevealCancel }: ModalProps) {
  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={handleRevealCancel}
    >
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reveal-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="reveal-modal-title">Reveal this region?</h2>
        <p>
          Revealing will mark the answer as completed and introduce its name
          into your list. Are you sure you want to see it now?
        </p>
        <div className="modal-actions">
          <button type="button" onClick={handleRevealConfirm}>
            Reveal
          </button>
          <button
            type="button"
            className="secondary"
            onClick={handleRevealCancel}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

export default Modal;
