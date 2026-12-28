#!/usr/bin/env bash
# Build both overview levels from the same georeferenced tiles used at zoom.
set -euo pipefail
cd "$(dirname "$0")/../public/terrain"

# Strip the four-pixel sampling gutters before joining the 12 × 6 grid.
# Resample the whole mosaic so shorelines cross tile boundaries seamlessly.
for y in {0..5}; do
  magick 12/{0..11}-"$y".webp -crop 900x900+4+4 +repage +append miff:-
done | magick miff:- -append -resize 4096x2048 -quality 90 -define webp:method=6 atlas.webp
magick atlas.webp -resize 1024x512 -quality 75 -define webp:method=6 preview.webp
