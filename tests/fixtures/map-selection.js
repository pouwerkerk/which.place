// Drive the real selection hook with imports the browser test can settle in
// any order. No test-only exports or fake loaders in the shipped game.
import { createElement, StrictMode, useLayoutEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { useMapSelection } from "../../src/games/maps/use-map-selection";

const requests = [];
const pushes = [];
let resets = 0;
function loadAtlas() {
  const request = Promise.withResolvers();
  requests.push(request);
  return request.promise;
}
const states = { label: "States", loadData: () => loadAtlas() };
const africa = { label: "Africa", continent: "Africa", loadData: loadAtlas };
const europe = { label: "Europe", continent: "Europe", loadData: loadAtlas };
const canada = { label: "Canada", loadData: () => loadAtlas() };
const navigate = ({ mode }) => {
  pushes.push(mode.label);
  window.arrive(mode);
};

function Game() {
  const [mode, arrive] = useState(states);
  const map = useMapSelection(
    { route: { game: "maps", mode }, navigate },
    false,
    () => resets++,
  );
  useLayoutEffect(() => {
    Object.assign(window, {
      map,
      arrive,
      africa,
      europe,
      canada,
      states,
      requests,
      results: () => [map.mode.label, map.practice, resets, pushes],
    });
  });
  return null;
}

createRoot(document.body.appendChild(document.createElement("div"))).render(
  createElement(StrictMode, null, createElement(Game)),
);
