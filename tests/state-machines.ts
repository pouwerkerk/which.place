import type { Delay } from "../src/games/flags/advance.tsx";
import type { TurnEvent } from "../src/games/flags/turn.ts";
import type {
  Navigation,
  NavigationEvent,
} from "../src/navigation/navigation.ts";
import type { Route } from "../src/navigation/site.ts";
import {
  transitionRound as step,
  elapsedAt,
} from "../src/games/shared/round.ts";
import {
  describeBonus,
  initialProgress,
  summarizeProgress,
  transitionProgress as map,
  hasHint,
} from "../src/games/maps/progress.ts";
import {
  transitionTurn as turn,
  initialBoard,
  review,
  attempts,
} from "../src/games/flags/turn.ts";
import {
  transitionNavigation,
  canSyncSettings,
} from "../src/navigation/navigation.ts";
import { home, flagRoutes, mapRoutes } from "../src/navigation/site.ts";
import {
  attachTerrain,
  createTerrain,
} from "../src/rendering/globe/terrain.ts";
import assert from "node:assert/strict";
import { mock } from "node:test";
import { ImageBitmapLoader, TextureLoader } from "three";

export async function checkTransitions() {
  const ready = { status: "ready" } as const;
  const start = { type: "start", now: 10, practice: false } as const;
  const pause = { type: "pause", now: 10 } as const;
  const finish = {
    type: "finish",
    run: {
      id: "run",
      modeId: "states",
      finishedAt: 208,
      kind: "timed",
      total: 50,
      found: 1,
      bonus: 0,
      revealed: 0,
      elapsedMs: 8,
    },
  } as const;

  // The clock can legitimately read zero in all four timed phases.
  const running = step(ready, start);
  const paused = step(running, pause);
  assert.equal(paused.status, "paused");
  assert.equal(elapsedAt(paused, 200), 0);
  assert.equal(step(ready, pause), ready);
  assert.equal(step(running, { ...start, now: 20 }), running);
  const resumed = step(paused, { ...start, now: 200 });
  const held = step(resumed, { type: "pause", now: 205 });
  assert.equal(elapsedAt(step(held, { ...start, now: 300 }), 303), 8);
  const practice = step(ready, { ...start, practice: true });
  assert.equal(practice.status, "practice");
  assert.equal(step(practice, pause), practice);
  for (const state of [ready, running, paused, practice]) {
    const done = step(state, finish);
    assert.equal(done.status, "finished");
    assert.equal(elapsedAt(done, 400), 8);
    for (const event of [start, pause, finish])
      assert.equal(step(done, event), done);
    assert.deepEqual(step(done, { type: "reset" }), ready);
  }

  const cards = ["Niger", "Nigeria", "Ghana"].map((name: string) => ({
    name,
    id: name,
    image: name + ".svg",
    aspect: 1.5,
    aliases: [],
    optional: false,
  }));
  const empty = initialProgress();
  const hint = { type: "hint" } as const;
  assert.equal(map(empty, hint), empty);
  const selected = map(empty, { type: "focus", region: cards[0] });
  const hinted = map(selected, hint);
  assert.equal(hinted.feedback.kind, "hint");
  const first = map(hinted, { type: "guess", region: cards[0] });
  assert.equal(first.feedback.kind, "correct");
  assert.equal(empty.guessed.size, 0);
  assert.equal(map(first, hint), first);
  const clue = map(map(first, { type: "focus", region: cards[1] }), hint);
  const repeated = map(clue, { type: "guess", region: cards[0] });
  assert.ok(hasHint(repeated.feedback));
  assert.ok(!hasHint(map(repeated, { type: "focus", region: null }).feedback));
  const second = map(first, { type: "guess", region: cards[1] });
  assert.equal(
    map(second, { type: "expire", feedback: first.feedback }),
    second,
  );
  assert.equal(
    map(second, { type: "expire", feedback: second.feedback }).feedback.kind,
    "idle",
  );
  const revealed = map(second, { type: "reveal", region: cards[2] });
  const bonus = { id: "bonus", name: "Bonus", aliases: [], optional: true };
  const summary = summarizeProgress(
    [...cards, bonus],
    new Set([cards[0].id, bonus.id]),
    revealed.assisted,
  );
  assert.deepEqual(summary, {
    total: 3,
    count: 1,
    missed: [cards[1], cards[2]],
    remaining: [cards[1]],
    revealed: 1,
    collected: [cards[0], cards[2], bonus],
    bonus: { found: 1, revealed: 0 },
  });
  // A revealed bonus stays out of the count beside the required places.
  const { revealed: required, bonus: bonuses } = summarizeProgress(
    [...cards, bonus],
    new Set(),
    new Set([cards[2].id, bonus.id]),
  );
  assert.equal(required, 1);
  assert.equal(describeBonus(bonuses), "Bonus: 1 revealed");
  assert.equal(
    describeBonus({ found: 2, revealed: 1 }),
    "Bonus: 2 found · 1 revealed",
  );
  assert.equal(describeBonus({ found: 0, revealed: 0 }), "");
  const duplicate = map(revealed, { type: "guess", region: cards[2] });
  assert.equal(duplicate.feedback.kind, "duplicate");
  assert.deepEqual([...duplicate.guessed], ["Niger", "Nigeria"]);
  assert.deepEqual([...duplicate.assisted], ["Ghana"]);

  const initial = initialBoard(cards);
  const next = { type: "advance" } as const;
  const submit = (chosen: string, delay: Delay): TurnEvent => ({
    type: "submit",
    chosen,
    delays: { correct: delay, wrong: delay, skip: delay },
  });
  const skip = (delay: Delay): TurnEvent => ({ type: "skip", delay });
  for (const delay of [0, 1, 2, 3, 4, 5, "manual"] as const) {
    for (const event of [
      skip(delay),
      submit("niger", delay),
      submit("wrong", delay),
    ]) {
      const responded = turn(initial, event);
      const deferred = event.type === "skip";
      assert.equal(attempts(responded), deferred ? 0 : 1);
      assert.equal(
        responded.streak,
        Number(event.type === "submit" && event.chosen === "niger"),
      );
      assert.equal(responded.found.size, responded.streak);
      assert.equal(responded.turn.status, delay === 0 ? "question" : "waiting");
      if (delay !== 0) {
        for (const blocked of [
          skip(0),
          submit("Niger", 0),
          { type: "type" as const, text: "x" },
        ])
          assert.equal(turn(responded, blocked), responded);
        const held = turn(responded, { type: "changeDelay", delay: "manual" });
        const instant = turn(held, { type: "changeDelay", delay: 0 });
        assert.ok(instant.turn.status === "question" && instant.turn.notice);
        assert.equal(instant.turn.notice.card, cards[0]);
        assert.equal(attempts(instant), attempts(responded));
      }
      const advanced = turn(responded, next);
      assert.equal(turn(advanced, next), advanced);
      assert.equal(advanced.cards[advanced.index], cards[1]);
      assert.equal(attempts(advanced), attempts(responded));
      assert.deepEqual(
        advanced.cards,
        deferred ? [cards[1], cards[2], cards[0]] : cards,
      );
    }
  }
  const scored = turn(initial, submit("Niger", 0));
  assert.ok(scored.turn.status === "question" && scored.turn.notice);
  const skipped = turn(scored, skip(0));
  assert.equal(skipped.streak, 1);
  assert.deepEqual(review(skipped), { attempted: [cards[0]], missed: [] });
  assert.equal(
    turn(skipped, { type: "dismiss", notice: scored.turn.notice }),
    skipped,
  );
  assert.deepEqual(skipped.cards, [cards[0], cards[2], cards[1]]);
  const last = turn(skipped, submit("wrong", 0));
  assert.equal(last.streak, 0);
  assert.deepEqual(review(last), {
    attempted: [cards[0], cards[2]],
    missed: [cards[2]],
  });
  assert.equal(turn(last, skip(0)), last);
  const done = turn(last, submit("Nigeria", "manual"));
  assert.equal(done.turn.status, "lastAnswer");
  assert.equal(attempts(done), 3);
  assert.equal(done.found.size, 2);
  assert.deepEqual(review(done).missed, [cards[2]]);
  for (const event of [next, skip(0), submit("Nigeria", 0)])
    assert.equal(turn(done, event), done);
  await checkNavigation();
  await checkTerrain();
  console.log(
    "Checked round phases, map feedback, flag turns, navigation, terrain loading and stale events.",
  );
}

async function checkNavigation() {
  const map = home();
  const flags = flagRoutes[0];
  const link = { type: "link", destination: flags } as const;
  const traverse = (
    index: number | null,
    destination: Route = flags,
  ): NavigationEvent => ({
    type: "traverse",
    destination,
    index,
  });
  const accept = { type: "settle", accept: true } as const;
  const cancel = { type: "settle", accept: false } as const;
  const back = traverse(1);
  const pick = { type: "navigate", destination: mapRoutes[0] } as const;
  const original = traverse(3, { ...map });
  const push = { type: "push" } as const;
  const replace = { type: "replace" } as const;

  // Each sequence starts on the home map at index 3. Check every step,
  // including effects that must not run while a dialog is open.
  type Step = [
    event: NavigationEvent,
    status: Navigation["status"],
    effect?: ReturnType<typeof transitionNavigation>["effect"],
    route?: Route,
    index?: number,
  ];
  const sequences: Record<string, Step[]> = {
    "confirm a link just once": [
      [link, "link"],
      [accept, "settled", push, flags, 4],
      [accept, "settled", undefined, flags, 4],
    ],
    "cancel a link": [
      [link, "link"],
      [cancel, "settled"],
    ],
    "same page": [[{ type: "link", destination: { ...map } }, "settled"]],
    "picker opens the home map at its own address": [
      [pick, "settled", push, mapRoutes[0], 4],
    ],
    "accept Back": [
      [back, "history"],
      [accept, "settled", replace, flags, 1],
    ],
    "reject Back": [
      [back, "history"],
      [cancel, "restoring", { type: "go", delta: 2 }],
      [cancel, "restoring"],
      [original, "settled"],
    ],
    "reject Forward": [
      [traverse(4), "history"],
      [cancel, "restoring", { type: "go", delta: -1 }],
      [original, "settled"],
    ],
    "reject after two Back requests": [
      [traverse(2, mapRoutes[0]), "history"],
      [back, "history"],
      [cancel, "restoring", { type: "go", delta: 2 }],
      [original, "settled"],
    ],
    "reverse Back before answering": [
      [back, "history"],
      [original, "settled"],
      [accept, "settled"],
    ],
    "reject an unmarked entry": [
      [traverse(null), "history"],
      [cancel, "settled", push, map, 4],
    ],
    "accept an unmarked entry": [
      [traverse(null), "history"],
      [accept, "settled", replace, flags, 3],
    ],
  };
  for (const [name, steps] of Object.entries(sequences)) {
    let state: Navigation = { status: "settled", route: map, index: 3 };
    for (const [event, status, effect, route = map, index = 3] of steps) {
      const next = transitionNavigation(Object.freeze(state), event);
      state = next.state;
      assert.deepEqual(next.effect, effect, name);
      assert.equal(state.status, status, name);
      assert.equal(state.index, index, name);
      // The pageview effect follows route identity, including on a rollback.
      assert.equal(state.route, route, name);
      assert.equal(
        "destination" in state ? state.destination : undefined,
        (status === "link" || status === "history") && "destination" in event
          ? event.destination
          : undefined,
        name,
      );
      assert.equal(canSyncSettings(state, false), status === "settled", name);
      assert.equal(canSyncSettings(state, true), false, name);
    }
  }
}

// Deliver both requests in a controlled order without a WebGL context or network.
async function checkTerrain() {
  type TextureStub = { dispose: () => void };
  type BitmapStub = { close: () => void };
  const requests = new Map<
    string,
    { success: (texture: TextureStub) => void; fail: () => void }
  >();
  const bitmaps = new Map<string, (bitmap: BitmapStub) => void>();
  const load = mock.method(
    TextureLoader.prototype,
    "load",
    (
      url: string,
      success: (texture: TextureStub) => void,
      _: unknown,
      fail: () => void,
    ) => {
      requests.set(url, { success, fail });
    },
  );
  const original = globalThis.matchMedia;
  const originalBitmap = globalThis.createImageBitmap;
  const bitmapLoad = mock.method(
    ImageBitmapLoader.prototype,
    "load",
    function (
      this: ImageBitmapLoader,
      url: string,
      success: (bitmap: BitmapStub) => void,
    ) {
      assert.equal(this.options.imageOrientation, "flipY");
      bitmaps.set(url, success);
    },
  );
  try {
    // Exercise the HTML image fallback independently of the Node version.
    Reflect.deleteProperty(globalThis, "createImageBitmap");
    for (const reduced of [true, false]) {
      Object.assign(globalThis, { matchMedia: () => ({ matches: reduced }) });
      for (const order of ["atlas", "preview", "failure", "disposed"]) {
        requests.clear();
        const { material, light } = createTerrain();
        const error = mock.fn();
        const terrain = attachTerrain({ material, light }, error);
        const small = requests.get("/terrain/preview.webp");
        const large = requests.get("/terrain/atlas.webp");
        assert.ok(small && large);
        const preview = { dispose: mock.fn() };
        const atlas = { dispose: mock.fn() };
        const uniforms = material.uniforms;
        if (order === "failure") {
          small.fail();
          assert.equal(error.mock.callCount(), 0);
          large.fail();
          assert.equal(error.mock.callCount(), 1);
          terrain.dispose();
          continue;
        }
        if (order === "disposed") terrain.dispose();
        if (order === "preview") {
          small.success(preview);
          assert.equal(uniforms.atlas.value, preview);
          large.success(atlas);
          assert.equal(uniforms.preview.value, reduced ? null : preview);
        } else {
          large.success(atlas);
          small.success(preview);
        }
        assert.equal(error.mock.callCount(), 0);
        assert.equal(uniforms.ready.value, order !== "disposed");
        assert.equal(uniforms.atlas.value, order === "disposed" ? null : atlas);
        if (order !== "disposed") terrain.dispose();
        assert.equal(preview.dispose.mock.callCount(), 1);
        assert.equal(atlas.dispose.mock.callCount(), 1);
      }
    }
    // A bitmap can finish decoding after the player switches views.
    globalThis.createImageBitmap = mock.fn();
    for (const late of [false, true]) {
      bitmaps.clear();
      const terrain = attachTerrain(createTerrain(), assert.fail);
      const bitmap = { close: mock.fn() };
      if (late) terrain.dispose();
      const decoded = bitmaps.get("/terrain/atlas.webp");
      assert.ok(decoded);
      decoded(bitmap);
      if (!late) {
        assert.equal(bitmap.close.mock.callCount(), 0);
        terrain.dispose();
      }
      assert.equal(bitmap.close.mock.callCount(), 1);
    }
  } finally {
    bitmapLoad.mock.restore();
    if (originalBitmap === undefined)
      Reflect.deleteProperty(globalThis, "createImageBitmap");
    else globalThis.createImageBitmap = originalBitmap;
    load.mock.restore();
    if (original === undefined)
      Reflect.deleteProperty(globalThis, "matchMedia");
    else globalThis.matchMedia = original;
  }
}
