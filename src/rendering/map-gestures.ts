type Camera = {
  start(): void;
  pan(dx: number, dy: number): void;
  pinch(factor: number, event: MouseEvent): void;
  end(): void;
};

// Only the owner of an interaction can extend its lifetime.
type Interaction =
  | { kind: "idle" }
  | { kind: "pan" | "wheelPinch"; timer: number }
  | { kind: "safariPinch"; scale: number };

// OrbitControls and OpenLayers already handle touch pointers. Some browsers
// deliver the same gestures as pixel scrolling and a separate pinch instead.
export function mapGestures(element: HTMLElement, camera: Camera) {
  const listeners = new AbortController();
  const options = { signal: listeners.signal, capture: true, passive: false };
  const touches = new Set<number>();
  let tap: PointerEvent | undefined;
  let interaction: Interaction = { kind: "idle" };

  function finish() {
    if (interaction.kind === "idle") return;
    if ("timer" in interaction) clearTimeout(interaction.timer);
    interaction = { kind: "idle" };
    camera.end();
  }

  function down(event: PointerEvent) {
    finish();
    if (event.pointerType !== "touch") return;
    touches.add(event.pointerId);
    tap = touches.size === 1 ? event : undefined;
  }

  function move(event: PointerEvent) {
    // Check the entire drag. The globe's click detector only checks the
    // distance between successive samples, which misses slow swipes.
    if (
      tap?.pointerId === event.pointerId &&
      Math.hypot(event.clientX - tap.clientX, event.clientY - tap.clientY) > 5
    )
      tap = undefined;
  }

  function up(event: PointerEvent) {
    if (!touches.delete(event.pointerId)) return;
    move(event);
    if (!tap) event.preventDefault();
    tap = undefined;
  }

  // An explicit browser pinch can take over a single-pointer drag. With
  // two live contacts the renderer already handles the pinch directly.
  function beginPinch() {
    finish();
    tap = undefined;
    camera.start();
  }

  function wheel(event: WheelEvent) {
    if (event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL) return;
    const input = event as WheelEvent & {
      sourceCapabilities?: { firesTouchEvents: boolean };
      wheelDeltaY?: number;
    };
    // Keep line/page wheels and conventional mouse notches on native zoom.
    const notch =
      !("timer" in interaction) &&
      !event.deltaX &&
      Math.abs(event.deltaY) >= 40 &&
      !!input.wheelDeltaY &&
      input.wheelDeltaY % 120 === 0;
    const swipe =
      input.sourceCapabilities?.firesTouchEvents ||
      (navigator.platform.startsWith("Mac") && !notch);
    if (!event.ctrlKey && !swipe) return;

    event.preventDefault();
    event.stopPropagation();
    // A pinch can arrive while the browser is still delivering decreasing
    // scroll deltas from the last swipe. Give the pinch its own interaction
    // and don't let those trailing deltas move the map or extend its timer.
    if (interaction.kind === "safariPinch" || touches.size >= 2) return;
    const pinching = interaction.kind === "wheelPinch";
    if (!event.ctrlKey && (touches.size || pinching)) return;
    if (event.ctrlKey && !pinching) beginPinch();
    else if (interaction.kind === "idle") camera.start();
    if ("timer" in interaction) clearTimeout(interaction.timer);
    interaction = {
      kind: event.ctrlKey ? "wheelPinch" : "pan",
      timer: window.setTimeout(finish, 160),
    };
    if (event.ctrlKey) camera.pinch(Math.exp(-event.deltaY / 100), event);
    else camera.pan(event.deltaX, event.deltaY);
  }

  // Safari reports a cumulative magnification from the start of a pinch.
  function gesture(event: Event) {
    event.preventDefault();
    if (touches.size >= 2) return;
    if (event.type === "gestureend") {
      if (interaction.kind === "safariPinch") finish();
      return;
    }
    if (event.type === "gesturestart") {
      beginPinch();
      interaction = { kind: "safariPinch", scale: 1 };
      return;
    }
    const pinch = event as MouseEvent & { scale: number };
    if (
      interaction.kind !== "safariPinch" ||
      !(pinch.scale > 0) ||
      !Number.isFinite(pinch.scale)
    )
      return;
    camera.pinch(pinch.scale / interaction.scale, pinch);
    interaction.scale = pinch.scale;
  }

  element.addEventListener("pointerdown", down, options);
  element.addEventListener("pointermove", move, options);
  element.addEventListener("pointerup", up, options);
  element.addEventListener("pointercancel", up, options);
  element.addEventListener("wheel", wheel, options);
  for (const name of ["gesturestart", "gesturechange", "gestureend"])
    element.addEventListener(name, gesture, options);
  return () => {
    listeners.abort();
    finish();
  };
}
