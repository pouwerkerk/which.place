import { Info } from "lucide-react";
import { useId, useRef } from "react";
import type { GameRegion } from "../../types";

// A popover sits above the drawer's dialog and closes on Escape or an outside
// tap. The button's description reads the reason without opening it.
export default function BonusInfo({ region }: { region: GameRegion }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  if (!region.bonusReason) return null;

  function show() {
    const tip = popover.current!;
    tip.togglePopover(true);
    const anchor = button.current!.getBoundingClientRect();
    const { width, height } = tip.getBoundingClientRect();
    const gap = 8;
    const left = anchor.right - width;
    const above = anchor.top - height - gap;
    tip.style.left = Math.max(gap, left) + "px";
    tip.style.top = (above >= gap ? above : anchor.bottom + gap) + "px";
  }
  const hide = () => popover.current?.togglePopover(false);

  return (
    <>
      <button
        ref={button}
        type="button"
        className="bonus-info"
        aria-label={`Why ${region.name} is a bonus`}
        aria-describedby={id}
        // Keep the answer field focused, like the rows do.
        onMouseDown={(event) => event.preventDefault()}
        onClick={show}
        onPointerEnter={(event) => event.pointerType === "mouse" && show()}
        onPointerLeave={(event) => event.pointerType === "mouse" && hide()}
        onBlur={hide}
      >
        <Info size={16} aria-hidden="true" />
      </button>
      <div ref={popover} id={id} popover="auto" className="bonus-reason">
        {region.bonusReason}
      </div>
    </>
  );
}
