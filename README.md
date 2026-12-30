# [<img src="src/components/which-place.webp" alt="Which Place" width="192" height="96">](https://which.place/)

How many places can you name from memory? Fill in a globe, a flat map or an alphabetical list. Match a flag to a place or name its capital.

**[Play Which Place](https://which.place/)** · [How to play](docs/how-to-play.md)

- [World map](https://which.place/maps/world/) — name 194 countries against the clock.
- [US states](https://which.place/maps/us-states/?mode=practice) — practice at your own pace.
- [Canada](https://which.place/maps/canada/) — fill in all 13 provinces and territories without a map.
- [World capitals](https://which.place/capitals/world/) — choose a city or type the capital from memory.
- [World flags](https://which.place/flags/world/?difficulty=hard) — pick the right flag from six similar designs.

No account needed. Your browser saves your run history. On which.place, you can turn off usage analytics under **Privacy**.

## Run locally

With Node.js 24 and npm installed, run these commands from the repository root.

```sh
npm ci
npm run dev
```

Open the local URL Astro prints. The game needs no API keys or extra map downloads.

For offline play, run `npm run offline` and open `dist/Which Place.html` in a browser.

## Contribute

See the [contributor guide](CONTRIBUTING.md) for tests, a tour of the code and deployment instructions.

## License

The original code and documentation use the [MIT License](LICENSE). Maps, flags, fonts, data and other third-party materials have [their own credits and terms](THIRD_PARTY.md).
