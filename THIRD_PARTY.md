# Which Place third-party credits

These notices describe third-party materials used by Which Place. Each retains
its own terms. Credits do not imply endorsement.

## Maps and country data

- [US Atlas](https://github.com/topojson/us-atlas) supplies state boundaries
  from the [US Census Bureau's 2017 cartographic boundary files](https://www.census.gov/geographies/mapping-files/time-series/geo/carto-boundary-file.html).
  [World Atlas](https://github.com/topojson/world-atlas) supplies country
  boundaries from Natural Earth. Both TopoJSON packages credit Michael Bostock
  and include the ISC license.
- The country roster contains information from
  [world-countries](https://github.com/mledoze/countries) by Mohammed Le Doze
  and contributors, available under the
  [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
  To reproduce the compact roster from [the source data](https://unpkg.com/world-countries@5.1.0/countries.json),
  exclude ATA and entries without a numeric code except UNK, which uses XK.
  Keep `cca2`, `ccn3`, `name.common`, `name.official`, `region`, `subregion`,
  `area`, `latlng`, `capital` and `unMember`. Apply the capital updates in
  `scripts/capitals.ts`. The game groups American countries in the
  South America subregion separately from the remainder of the Americas.
  The adapted dataset is also available under ODbL 1.0. In either edition,
  open **About → Credits → Country data (JSON)** for the exact roster. The
  web build also serves it at `/countries.json`. Flag artwork comes from a
  separate source.

- US state and Canadian subdivision capitals are individual geographic facts
  checked against [50states](https://www.50states.com/tools/thelist.htm)
  and the Government of Canada’s [Discover Canada](https://www.canada.ca/en/immigration-refugees-citizenship/corporate/publications-manuals/discover-canada/read-online/canadas-regions.html).
  The capital of Equatorial Guinea follows its government’s
  [January 2026 decree](https://www.guineaecuatorialpress.com/noticias/decreto_ley_por_el_que_se_declara_la_ciudad_de_la_paz_djibloho_capital_de_la_republica_de_guinea_ecuatorial).

## Terrain and sky

- Tom Patterson, Nathaniel Vaughn Kelso and the other contributors to
  [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) supply
  public-domain map data. All terrain comes from
  [Natural Earth I at 1:10m](https://www.naturalearthdata.com/downloads/10m-raster-data/10m-natural-earth-1/).
  We crop, resample and color-adjust the detail tiles, then combine the
  tiles to make the overview and preview.
- The sky texture combines processed grayscale versions of NASA Earth
  Observatory's [2016 Black Marble night lights](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/)
  and the [Blue Marble cloud composite](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/)
  by Reto Stöckli, NASA Goddard Space Flight Center. See
  [NASA's image and media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/).

## Flags

John Morris's [Hata](https://github.com/johnmorrisdotca/hata) supplies subdivision
names and all flag SVGs except Oman’s. Its MIT license covers the library. The drawings
have individual terms and some national symbols have separate usage restrictions.
The installed package's [manifest](https://unpkg.com/@johnmorrisdotca/hata@1.40.0/dist/manifest.json)
and [notices](https://unpkg.com/@johnmorrisdotca/hata@1.40.0/NOTICE.md) identify
the source, artist and terms for each drawing. The game adds texture and shadows
with CSS. US Hard mode also generates WebP copies with lettering covered
by solid colors. The original SVGs remain unchanged.

- Oman. Which Place uses its own illustration of the national flag, based on
  Annexes 1 and 2 of [Royal Decree 99/2026](https://www.mjla.gov.om/modules/decrees/download.php?file=1493#page=3).
  The measurements follow the flag diagram. The swords, belt and khanjar
  have simplified ornament for small screens. Hata’s full notice includes a
  different Oman drawing that we exclude from both builds.
  [Oman’s rules for the national emblem](https://www.omaninfo.om/en/pages/161/show/600)
  apply separately. This illustration carries no claim of official approval.
- [Mississippi, via Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Flag_of_Mississippi.svg).
  Hata records permission for free use and credits Rocky Vaughn, Sue Anna Joe,
  Dominique Pugh, Clay Moss, Kara Giles, Micah Whitson and the Mississippi
  Department of Archives and History.

## Fonts, icons and software

[Manrope](https://github.com/googlefonts/manrope) and
[Fraunces](https://github.com/undercasetype/Fraunces) come from Fontsource
under the [SIL Open Font License 1.1](https://openfontlicense.org/open-font-license-official-text/).
The [Lucide](https://lucide.dev/license) package includes ISC notices for Lucide
and MIT notices for Feather-derived icons.

Each build includes the notices for its bundled software, fonts, data and
artwork. The web version also includes the Astro runtime and React renderer.
