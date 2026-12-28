import MapGame from "./map-game";
import Shell, { lazyFlags } from "./shell";

// A map page ships the map. Flags load only if the player switches games.
export default function MapsPage() {
  return <Shell maps={MapGame} flags={lazyFlags} />;
}
