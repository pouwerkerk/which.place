# Which Place state machines

Start with the event the player triggered. A guess changes map progress, a pause changes the round clock, and a view change replaces the renderer. Keeping them separate lets someone switch to a flat map while keeping the same answers, time and text.

## Gameplay

| Change | Transition function | Where the result goes |
| --- | --- | --- |
| Start, pause, resume, finish, reset | [transitionRound](../src/utils/round.ts) | [useRound](../src/utils/use-round.ts) samples the clock and records results. [TimerCard](../src/components/timer-card.tsx) displays time. |
| Focus, hint, guess, reveal, expire feedback, debug toggle | [transitionProgress](../src/utils/map-progress.ts) | [MapGame](../src/map-game.tsx) checks the remaining required places and finishes with the updated progress. |
| Type, submit, skip, advance, change delay, dismiss a notice | [transitionTurn](../src/flags/turn.ts) | [FlagRound](../src/flags/flags.tsx) runs the countdown, moves focus and finishes with the updated board. |

### Both games

```mermaid
stateDiagram-v2
    [*] --> ready
    ready --> running : timed start
    ready --> practice : untimed start
    running --> paused : pause
    paused --> running : start
    running --> finished : finish
    paused --> finished : finish
    practice --> finished : finish
    ready --> finished : finish early
    finished --> ready : reset
```

- Reset from any phase returns to ready. A new round also clears game progress. A retry starts with a subset of places.
- Only running has a clock origin. Pausing at zero still means paused. Only finished carries a scored run. Additional start, pause and finish events leave that result intact.
- The caller supplies the **post-answer** snapshot to finish, including the last answer even if React has yet to render it. [Scoring](../src/utils/run-history.ts) uses stable mode and place IDs. Practice and retries have no elapsed time. Debug play skips history.
- Start, pause and finish are actions. Timer ticks only refresh the display. Opening a dialog and pausing a round are separate actions.

### Maps

| Owner | States and rules |
| --- | --- |
| [GuessOverlay](../src/components/guess-overlay.tsx) | Suggested, editing or rejected. A first-letter hint fills an empty field. A rejected submission keeps the text selected. |
| [indexAnswers](../src/utils/answers.ts) | Fresh, extend or overlap. Score an exact normalized match immediately. After Niger, typing `ia` can score Nigeria. Extending Vatican to Vatican City clears the field without a duplicate. Overlap lets the last letters of a match start the next one. |
| [Progress](../src/utils/map-progress.ts) | Focus is independent of guessed and assisted IDs. Feedback is idle, hint, correct, duplicate or revealed. A duplicate preserves an active hint. A timeout may clear only the matching success. |
| [MapGame](../src/map-game.tsx) | A load is idle, loading or failed. The selection travels with the request. A cancelled import cannot replace the current game. Retry uses the failed selection. Drawing is tracked separately by region array identity. An unavailable renderer still allows typing. |
| [Map keyboard](../src/utils/use-map-keyboard.ts) | Focus, pointer type, viewport size and zoom determine the layout. A compact viewport under 360 CSS pixels high places the input at the top. Other compact layouts place it at the bottom. Blur restores the full layout. |

### Flags

| Current turn | Event | Next turn |
| --- | --- | --- |
| Question | Submit or skip with immediate advance | Question with a notice for the previous card |
| Question | Submit or skip with a countdown or manual advance | Waiting with feedback and delay |
| Waiting | Next, countdown expiry or change to immediate | Question |
| Waiting | Change to another countdown or manual | Waiting with the new delay |
| Question on final card | Submit | Last answer, then round results |

A submitted answer counts while waiting. A skip never counts or breaks a streak. Advancing a skip moves that card to the end, preserving the answered prefix. The last card cannot be skipped. Waiting blocks further answers and the last answer is terminal. A dismissal must match the current notice.

[Advance settings](../src/flags/advance.tsx) store independent choices for correct, wrong and skipped answers. Dialogs freeze the countdown. Pausing unmounts it and retains the remaining time. [Deck creation](../src/flags/deck.ts) and choice shuffling happen outside the transition. Scope, style, practice and Hard mode belong to the round. Retry excludes unplayed cards.

## Navigation, dialogs and persistence

| Owner | States and rules |
| --- | --- |
| [Shell](../src/shell.tsx) and [routes](../src/site.ts) | Settled → link or history → settled. A link waits before pushing. Back and Forward already changed the address, so refusing may enter restoring until the original entry returns. Reversing a pending Back dismisses the leave prompt. Settings sync only when settled. Offline routes use the fragment. |
| [Shell](../src/shell.tsx) and [welcome](../src/components/welcome.tsx) | Static intro gives way to the React island. Suspense handles loading the other game. The home welcome leaves when play starts. |
| [Map picker](../src/components/top-overlay.tsx) and [flag picker](../src/flags/flags.tsx) | Opening creates a draft. Choosing a game submits the selection. Closing discards the draft. An active game asks before replacing a round. |
| [Map](../src/map-game.tsx) and [flag](../src/flags/flags.tsx) confirmations | No request or one pending action. A switch carries its settings and a reveal carries its place. Cancel drops the request. An external leave request answers the shell through `settle`. |
| [Options](../src/components/timer-card.tsx), [footer](../src/components/site-footer.tsx), [modal](../src/components/modal.tsx) | Native dialogs own open, close and focus. Options shows the menu, help or expanded advance settings. About and Privacy have separate dialogs. |
| [Progress list](../src/components/progress-card.tsx) and [scroll fade](../src/components/scroll-fade.tsx) | Collected or missed places come from progress and review selection. Scroll position and overflow determine fading. |
| [Run history](../src/components/run-history.tsx) and [storage](../src/utils/use-run-history.ts) | Runs → confirm clear → runs or clear failed. A failed save puts the tab in temporary mode. Late storage events cannot overwrite temporary results. A successful clear restores sync. |
| [Analytics](../src/utils/analytics.ts), [preferences](../src/components/analytics-setting.tsx) and [privacy signals](../src/utils/privacy-signals.ts) | Check eligibility at capture. Deduplicate page views by accepted path and readiness per page load. A reported round goes from started to finished to closed on retry. A blocked start or finish closes that sequence. Preference write failures stay visible. |

## Map rendering and input

Per-frame state lives with the resource that owns its callbacks. Keep frame handles, textures and pointer contacts out of the round reducer.

| Owner | States and rules |
| --- | --- |
| [MapStage](../src/components/map-stage.tsx) and [MapBoundary](../src/globe/map-boundary.tsx) | Keep showing the old view while the requested renderer loads. Fold once the new view draws the current regions. Reduced motion or missing projection support cuts directly to the new view. A renderer error offers the other view. |
| [Globe](../src/globe/earth.tsx) and [flat map](../src/flat/flat-map.tsx) | Mount, measure, draw and [report after paint](../src/utils/after-paint.ts). Cleanup cancels pending work. Selection highlights expire independently of game progress. |
| [Gestures](../src/utils/map-gestures.ts) | Idle, pan, wheel pinch or Safari pinch. A pinch takes over a pan. Trailing scroll events cannot prolong it. Contact count and drag distance distinguish taps from native gestures. |
| [Globe camera](../src/globe/use-camera.ts) and [flat camera](../src/flat/camera.ts) | Globe motion is idle, flying to a destination or settling after a drag. A replacement cancels the previous frame. OpenLayers owns flat view motion. [Surface](../src/flat/surface.ts) owns the projection animation. |
| [Terrain](../src/globe/terrain.ts) | Loading → preview → fading → atlas. A cached atlas can arrive first. Either image is usable alone. Both failing reports an error. Disposal releases late textures. Detail tiles move from wanted to pending to resident, then fade in or are evicted as the camera moves. |
| [Regional lighting](../src/globe/regional-light.ts) | Area changes blend the old and new masks. Sky loading advances a separate weather blend. Returning to World restores daylight. Disposal releases the textures. |

## Changing a transition

1. Find the owner above. Put data needed only in one state on that variant. Derive labels, counts and disabled controls from the state.
2. Test the event sequence, including cancellation or a late callback, in [state-machines.mjs](../tests/state-machines.mjs). Run `npm test` for these checks plus real names, decks, geography and scoring.
3. Keep time, randomness, navigation, persistence and analytics outside pure transitions. Test observable behavior with `npm run test:browser`. Its scenarios include [routes](../tests/routes.mjs), [flags](../tests/flags.mjs), [history](../tests/history.mjs), [keyboard](../tests/map-keyboard.mjs) and [gestures](../tests/gestures.mjs).
4. For changes crossing games or delivery formats, also run `npm run test:analytics` and `npm run test:offline`. Run `node tests/notices.mjs` after building both outputs.
