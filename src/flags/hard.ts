/// <reference types="vite/client" />
import { supportsHard, type Scope, type Style } from "./modes";

declare const __MASKED_STATES__: string[];
declare const __FLAG_NEIGHBORS__: Record<string, string[]>;

const artwork = import.meta.glob<string>("/.cache/hard-flags/US-??.webp", {
  eager: true,
  query: "?url",
  import: "default",
});

export function hardArtwork(files: Record<string, string>) {
  const urls = new Map<string, string>();
  for (const id of __MASKED_STATES__) {
    const image = files[`/.cache/hard-flags/${id}.webp`];
    if (!image) return null;
    urls.set(id, image);
  }
  return urls;
}

export const masked = hardArtwork(artwork);

export function canPlayHard(scope: Scope, style: Style) {
  return supportsHard(scope, style) && (scope.id !== "US" || !!masked);
}

// Reserve places for lookalikes even if a color grid misses a mirrored
// tricolor, a small crest, or a difference in aspect ratio.
const families = [
  ["RO", "TD", "MD", "AD"],
  ["MC", "ID", "PL"],
  ["IE", "CI"],
  ["AU", "NZ"],
  ["NL", "LU"],
  ["SI", "SK", "RU", "HR", "RS"],
  ["CO", "EC", "VE"],
  ["ML", "GN", "SN"],
  ["IT", "MX"],
  ["BH", "QA"],
  ["DK", "NO", "IS", "FI", "SE"],
  ["LV", "AT"],
  ["HN", "NI", "SV"],
  ["JO", "SD"],
  ["GH", "BO"],
  ["BD", "JP", "PW"],
  ["AR", "UY"],
  ["EG", "IQ", "YE"],
  ["TR", "TN"],
  ["MY", "US", "LR"],
  ["BZ", "HT", "KH"],
  ["CR", "TH"],
  ["CM", "SN", "ML"],
  ["GT", "AR"],
  ["TO", "WS"],
  ["KW", "AE"],
  ["BE", "DE"],
];

export function lookalikes(id: string) {
  return {
    family: families.filter((group) => group.includes(id)).flat(),
    near: __FLAG_NEIGHBORS__[id] ?? [],
  };
}
