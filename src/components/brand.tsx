import { Earth, Flag } from "lucide-react";
import logo from "./which-place.webp?url";
import { flagRoutes, followInPage, home, href } from "../navigation/site";

export function Brand({
  flags,
  switchGame,
}: {
  flags: boolean;
  switchGame?: () => void;
}) {
  const Icon = flags ? Earth : Flag;
  return (
    <>
      <img
        className="brand"
        src={logo}
        alt="which.place"
        width={128}
        height={64}
        draggable={false}
      />
      <a
        className="button glass game-link"
        data-on-flags={flags || undefined}
        href={href(flags ? home() : flagRoutes[0])}
        onClick={switchGame && ((event) => followInPage(event, switchGame))}
      >
        <Icon size={16} />
        {flags ? "Maps" : "Flags"}
      </a>
    </>
  );
}
