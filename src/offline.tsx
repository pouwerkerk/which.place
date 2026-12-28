// The single-file edition. Terrain is embedded in the page, and its routes
// live in the URL fragment because a file:// page cannot change its path.
import { createRoot } from "react-dom/client";
import { DefaultLoadingManager } from "three";
import Flags from "./games/flags/flag-game";
import MapGame from "./games/maps/map-game";
import Shell from "./navigation/shell";
import { routing } from "./navigation/site";

routing.hash = true;
DefaultLoadingManager.setURLModifier(
  (url) => document.getElementById(url)?.textContent ?? url,
);
createRoot(document.getElementById("root") as HTMLElement).render(
  <Shell maps={MapGame} flags={Flags} />,
);
