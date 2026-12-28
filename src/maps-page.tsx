import MapGame from "./games/maps/map-game";
import Shell, { lazyFlags } from "./navigation/shell";

// A map page ships the map. Flags load only if the player switches games.
export default function MapsPage() {
  return <Shell maps={MapGame} flags={lazyFlags} />;
}
