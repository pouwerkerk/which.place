import Flags from "./games/flags/flag-game";
import Shell, { lazyMaps } from "./navigation/shell";

// A flag page ships the flags. The globe loads only if the player switches games.
export default function FlagsPage() {
  return <Shell maps={lazyMaps} flags={Flags} />;
}
