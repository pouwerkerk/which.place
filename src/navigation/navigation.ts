import { pathFor, type Route } from "./site";

// route and index belong to the game on screen, even when the browser
// has already moved to another entry. Only an accepted move changes route.
export type Navigation = { route: Route; index: number } & (
  | { status: "settled" | "restoring" }
  | { status: "link"; destination: Route }
  | { status: "history"; destination: Route; arrived: number | null }
);

export type NavigationEvent =
  | { type: "navigate"; destination: Route } // Already approved by the game.
  | { type: "link"; destination: Route }
  | { type: "traverse"; destination: Route; index: number | null }
  | { type: "settle"; accept: boolean };

type Transition = {
  state: Navigation;
  effect?: { type: "push" | "replace" } | { type: "go"; delta: number };
};

export function canSyncSettings(state: Navigation, offline: boolean) {
  return state.status === "settled" && !offline;
}

function push(route: Route, index: number): Transition {
  return {
    state: { status: "settled", route, index: index + 1 },
    effect: { type: "push" },
  };
}

export function transitionNavigation(
  state: Navigation,
  event: NavigationEvent,
): Transition {
  const { route, index } = state;
  switch (event.type) {
    case "navigate":
    case "link":
      if (pathFor(event.destination) === pathFor(route)) return { state };
      if (event.type === "navigate") return push(event.destination, index);
      return {
        state: { status: "link", route, index, destination: event.destination },
      };

    case "traverse":
      // Forward can undo a pending Back. A rollback arrives here too.
      if (pathFor(event.destination) === pathFor(route))
        return {
          state: { status: "settled", route, index: event.index ?? index },
        };
      return {
        state: {
          status: "history",
          route,
          index,
          destination: event.destination,
          arrived: event.index,
        },
      };

    case "settle":
      if (state.status === "link")
        return event.accept
          ? push(state.destination, index)
          : { state: { status: "settled", route, index } };
      if (state.status !== "history") return { state };
      if (event.accept)
        return {
          state: {
            status: "settled",
            route: state.destination,
            index: state.arrived ?? index,
          },
          effect: { type: "replace" },
        };
      // Return to the original entry with its settings and Forward history.
      // For an unmarked entry (e.g. a typed fragment), we can't infer a delta.
      if (state.arrived === null || state.arrived === index)
        return push(route, index);
      return {
        state: { status: "restoring", route, index },
        effect: { type: "go", delta: index - state.arrived },
      };
  }
}
