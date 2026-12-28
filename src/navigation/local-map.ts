// The map for a time zone, by slug. The home page opens it on a first visit.
// The zone is only read in the browser to choose among the maps.
const zones: [slug: string, pattern: RegExp][] = [
  [
    "us-states",
    /^(US\/|Pacific\/(Honolulu|Johnston)$|America\/((Indiana|Kentucky|North_Dakota)\/|(Adak|Anchorage|Atka|Boise|Chicago|Denver|Detroit|Fort_Wayne|Indianapolis|Juneau|Knox_IN|Los_Angeles|Louisville|Menominee|Metlakatla|New_York|Nome|Phoenix|Shiprock|Sitka|Yakutat)$))/,
  ],
  [
    "south-america",
    /^(America\/(Argentina\/|(Araguaina|Asuncion|Bahia|Belem|Boa_Vista|Bogota|Buenos_Aires|Campo_Grande|Caracas|Catamarca|Cayenne|Cordoba|Coyhaique|Cuiaba|Eirunepe|Fortaleza|Guayaquil|Guyana|Jujuy|La_Paz|Lima|Maceio|Manaus|Mendoza|Montevideo|Noronha|Paramaribo|Porto_Acre|Porto_Velho|Punta_Arenas|Recife|Rio_Branco|Rosario|Santarem|Santiago|Sao_Paulo)$)|Atlantic\/(South_Georgia|Stanley)$|Pacific\/(Easter|Galapagos)$)/,
  ],
  ["north-america", /^(America\/|Atlantic\/Bermuda$)/],
  [
    "europe",
    /^(Europe\/|Arctic\/|Atlantic\/(Azores|Canary|Faeroe|Faroe|Jan_Mayen|Madeira|Reykjavik)$)/,
  ],
  [
    "africa",
    /^(Africa\/|Atlantic\/(Cape_Verde|St_Helena)$|Indian\/(Antananarivo|Comoro|Mahe|Mauritius|Mayotte|Reunion)$)/,
  ],
  ["asia", /^(Asia\/|Indian\/(Chagos|Maldives)$)/],
  ["oceania", /^(Australia\/|Pacific\/|Indian\/(Christmas|Cocos)$)/],
];

// UTC, Antarctica and anything unrecognised get the whole world.
export const localMap = (zone: string) =>
  zones.find(([, pattern]) => pattern.test(zone))?.[0] ?? "world";
