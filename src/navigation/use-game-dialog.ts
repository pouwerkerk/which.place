import { useCallback, useEffect, useState } from "react";
import type { GameProps } from "./shell";
import type { Route } from "./site";

// A local action carries its own payload. Back, Forward and footer links
// already have a destination in the shell and must settle that request.
export function useGameDialog<
  Request extends { action: "switch" | "finish" | "reset" | "reveal" },
>(
  { pending, settle }: Pick<GameProps, "pending" | "settle">,
  active: boolean,
  leaves: (route: Route) => boolean,
  accept: (request: Request) => void,
  beforeLeave?: () => void,
) {
  const [request, ask] = useState<Request | { action: "leave" } | null>(null);
  const close = useCallback(() => ask(null), []);

  useEffect(() => {
    if (!pending) {
      ask((current) => (current?.action === "leave" ? null : current));
    } else if (active && leaves(pending)) {
      ask({ action: "leave" });
    } else {
      settle(true);
    }
    // Decide once when a navigation request arrives, even if play continues.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending]);

  return {
    ask,
    close,
    dialog: request && {
      action: request.action === "leave" ? ("switch" as const) : request.action,
      cancel() {
        if (request.action === "leave") settle(false);
        close();
      },
      confirm() {
        close();
        if (request.action === "leave") {
          beforeLeave?.();
          settle(true);
        } else accept(request);
      },
    },
  };
}
