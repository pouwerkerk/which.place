# Which Place state machines

Start with the event the player triggered. A guess changes map progress, a pause changes the round clock, and a view change replaces the renderer. Keeping them separate lets someone switch to a flat map while keeping the same answers, time and text.

## Where to start

| Task | UI | Game logic |
| --- | --- | --- |
| Add a map interaction | [Map screen](../src/games/maps/map-game.tsx) and [answer panel](../src/games/maps/answer-panel.tsx) | [useMapSelection](../src/games/maps/use-map-selection.ts) loads the map. [useMapGame](../src/games/maps/use-map-game.ts) owns guesses and missed-place retries. [useMapView](../src/games/maps/use-map-view.ts) tracks drawing and the saved view. |
| Change a flag or capital interaction | [Flag screen](../src/games/flags/flag-game.tsx), [question](../src/games/flags/question.tsx) and [feedback](../src/games/flags/feedback.tsx) | [useFlagGame](../src/games/flags/use-flag-game.ts) handles one round. [useFlagSet](../src/games/flags/use-flag-set.ts) creates decks and carries preferences across rounds. |
| Change a score or retry | [Map progress](../src/games/maps/progress-card.tsx), [flag toolbar](../src/games/flags/toolbar.tsx) and [flag results](../src/games/flags/results.tsx) | Use `summarizeProgress` for maps or `review` for flags. Both keep the displayed list and retry set in sync. |
| Change how players leave a round | [Confirmation dialog](../src/components/modal.tsx) | [useGameDialog](../src/navigation/use-game-dialog.ts) handles pending navigation. Each game supplies the rules for leaving and the action to take. |

## Gameplay

| Change | Transition function | Where the result goes |
| --- | --- | --- |
| Start, pause, resume, finish, reset | [transitionRound](../src/games/shared/round.ts) | [useRound](../src/games/shared/use-round.ts) samples the clock and records results. [TimerCard](../src/components/timer-card.tsx) displays time. |
| Focus, hint, guess, reveal, expire feedback, debug toggle | [transitionProgress](../src/games/maps/progress.ts) | [useMapGame](../src/games/maps/use-map-game.ts) checks the remaining required places and finishes with the updated progress. |
| Type, submit, skip, advance, change delay, dismiss a notice | [transitionTurn](../src/games/flags/turn.ts) | [useFlagGame](../src/games/flags/use-flag-game.ts) moves focus and finishes with the updated board. [AdvanceCountdown](../src/games/flags/feedback.tsx) sends the next event. |

### All games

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
- The caller supplies the **post-answer** snapshot to finish, including the last answer even if React has yet to render it. [Scoring](../src/games/shared/run-history.ts) uses stable mode and place IDs. Practice and retries have no elapsed time. Debug play skips history.
- [useLeavePause](../src/games/shared/use-leave-pause.ts) pauses a running round when the tab is hidden or the window loses focus. Its notice goes from none to shown, or waits for an open dialog to close first. Dismissing the notice resumes play. Any other start or pause clears it. Practice has no clock, so leaving changes nothing.
- Start, pause and finish are actions. Timer ticks only refresh the display. Opening a dialog and pausing a round are separate actions.

### Maps

| Owner | States and rules |
| --- | --- |
| [GuessOverlay](../src/games/maps/guess-overlay.tsx) | Suggested, editing or rejected. A first-letter hint fills an empty field. A rejected submission keeps the text selected. |
| [indexAnswers](../src/games/maps/answers.ts) | Fresh, extend or overlap. Score a new exact match immediately. Keep a duplicate prefix in the field while it can still complete an uncollected answer (UK then Ukraine). Explicit submission still reports duplicates. After Niger, typing `ia` can score Nigeria. Extending Vatican to Vatican City clears the field without a duplicate. Overlap lets the last letters of a match start the next one. |
| [Progress](../src/games/maps/progress.ts) | Focus is independent of guessed and assisted IDs. Feedback is idle, hint, correct, duplicate or revealed. A duplicate preserves an active hint. A timeout may clear only the matching success. A revealed place leaves the remaining set and stays in the missed set for practice. Bonuses are excluded from both. The score arrows cycle through remaining places in longitude order on maps and alphabetically in List. A newly answered place stays the anchor for the next step. |
| [useMapSelection](../src/games/maps/use-map-selection.ts) | Idle → loading → idle or failed. The active map stays playable after failure. Retry keeps the requested mode, practice setting and source. Dismiss keeps the old round. Only the current request can reset progress. World and continents reuse one atlas. A picker selection navigates after success. A route from the shell already has an address. See [controlled load tests](../tests/map-selection.ts). |
| [useMapView](../src/games/maps/use-map-view.ts) | Drawing is tracked separately by region array identity. An unavailable renderer still allows typing. |
| [Answer list](../src/games/maps/answer-list.tsx) | List uses the sorted round roster and progress directly. Only earned bonuses appear. A focus change or accepted guess scrolls to the corresponding row. List skips the drawing step. A list-only quiz leaves the saved view unchanged. |
| [Map keyboard](../src/games/maps/use-map-keyboard.ts) | Focus, pointer type, viewport size and zoom determine the layout. A compact viewport under 360 CSS pixels high places the input at the top. Other compact layouts place it at the bottom. Blur restores the full layout. |

### Flags and capitals

After a full Canadian or US round, the player can start a bonus board. The main round stays finished. The bonus board uses the same turn transitions with its own choices and no clock or history write. Leaving the bonus returns to the main result. Its retry action always uses the original misses.

Both quizzes use the same turn logic. A capital card keeps the place as its prompt and the city as its answer. Switching between quizzes remounts the round and keeps the shared advance preferences. [Capital browser tests](../tests/capitals.ts) cover Match, Type, retries and the five-choice territory set.

| Current turn | Event | Next turn |
| --- | --- | --- |
| Question | Submit or skip with immediate advance | Question with a notice for the previous card |
| Question | Submit or skip with a countdown or manual advance | Waiting with feedback and delay |
| Waiting | Next, countdown expiry or change to immediate | Question |
| Waiting | Change to another countdown or manual | Waiting with the new delay |
| Question on final card | Submit | Last answer, then round results |

A submitted answer counts while waiting. A skip never counts or breaks a streak. Advancing a skip moves that card to the end, preserving the answered prefix. The last card cannot be skipped. Waiting blocks further answers and the last answer is terminal. A dismissal must match the current notice.

[Advance settings](../src/games/flags/advance.tsx) store independent choices for correct, wrong and skipped answers. Dialogs freeze the countdown. Pausing unmounts it and retains the remaining time. [Deck creation](../src/games/flags/deck.ts) and choice shuffling happen outside the transition. Scope, style, practice and Hard mode belong to the round. Changing the set remounts the round and preserves the delay preferences. Retry excludes unplayed cards.

## Navigation, dialogs and persistence

| Owner | States and rules |
| --- | --- |
| [Navigation](../src/navigation/navigation.ts) | A link waits for confirmation before pushing. Back and Forward already moved the browser. Refusing a move between indexed entries enters `restoring` until the original entry returns. Reversing a pending Back clears the request. The displayed route stays the same until acceptance. |
| [Browser history](../src/navigation/shell.tsx) and [routes](../src/navigation/site.ts) | The shell applies each push, replace or history jump once. Settings sync only when settled. Offline routes use the fragment. Pageviews follow the displayed route. |
| [Shell](../src/navigation/shell.tsx) and [welcome](../src/games/maps/welcome.tsx) | Static intro gives way to the React island. Suspense handles loading the other game. The home welcome leaves when play starts. |
| [Map picker](../src/games/maps/top-overlay.tsx) and [flag picker](../src/games/flags/picker.tsx) | Opening creates a draft. Choosing a game submits the selection. Closing discards the draft. An active game asks before replacing a round. |
| [Game confirmations](../src/navigation/use-game-dialog.ts) | No request or one pending action. A switch carries its settings and a reveal carries its place. Cancel drops the request. An external leave request answers the shell through `settle`. |
| [Options](../src/components/timer-card.tsx), [footer](../src/components/site-footer.tsx), [modal](../src/components/modal.tsx) | Native dialogs own open, close and focus. Options shows the menu, help or expanded advance settings. About and Privacy have separate dialogs. |
| [Progress list](../src/games/maps/progress-card.tsx) and [scroll fade](../src/components/scroll-fade.tsx) | Collected or missed places come from progress and review selection. Scroll position and overflow determine fading. |
| [Run history](../src/components/run-history.tsx) and [storage](../src/games/shared/use-run-history.ts) | Runs → confirm clear → runs or clear failed. A failed save puts the tab in temporary mode. Late storage events cannot overwrite temporary results. A successful clear restores sync. |
| [Analytics](../src/analytics/analytics.ts), [preferences](../src/analytics/analytics-setting.tsx) and [privacy signals](../src/analytics/privacy-signals.ts) | Check eligibility at capture. Deduplicate page views by accepted path and readiness per page load. A reported round goes from started to finished to closed on retry. A blocked start or finish closes that sequence. Both switches and capture read the same preference before reporting. Browser-wide opt-out falls back to this tab, then to the current page. The controls explain temporary choices. Unreadable preferences and browser privacy signals block capture. |

## Map rendering and input

Per-frame state lives with the resource that owns its callbacks. Keep frame handles, textures and pointer contacts out of the round reducer.

| Owner | States and rules |
| --- | --- |
| [MapStage](../src/rendering/map-stage.tsx) and [MapBoundary](../src/rendering/globe/map-boundary.tsx) | Keep showing the old view while the requested renderer loads. Fold once the new view draws the current regions. Reduced motion or missing projection support cuts directly to the new view. A renderer error offers the other view. |
| [Globe](../src/rendering/globe/earth.tsx) and [flat map](../src/rendering/flat/flat-map.tsx) | Mount, measure, draw and [report after paint](../src/rendering/after-paint.ts). Cleanup cancels pending work. Unanswered selections stay highlighted. Revisiting an answered place flashes it briefly. |
| [Gestures](../src/rendering/map-gestures.ts) | Idle, pan, wheel pinch or Safari pinch. A pinch takes over a pan. Trailing scroll events cannot prolong it. Contact count and drag distance distinguish taps from native gestures. |
| [Globe camera](../src/rendering/globe/use-camera.ts) and [flat camera](../src/rendering/flat/camera.ts) | Globe motion is idle, flying to a destination or settling after a drag. A replacement cancels the previous frame. OpenLayers owns flat view motion. [Surface](../src/rendering/flat/surface.ts) owns the projection animation. |
| [Terrain](../src/rendering/globe/terrain.ts) | Loading → preview → fading → atlas. A cached atlas can arrive first. Either image is usable alone. Both failing reports an error. Disposal releases late textures. Detail tiles move from wanted to pending to resident, then fade in or are evicted as the camera moves. |
| [Regional lighting](../src/rendering/globe/regional-light.ts) | Area changes blend the old and new masks. Sky loading advances a separate weather blend. Returning to World restores daylight. Disposal releases the textures. |

## Changing a transition

1. Find the owner above. Put data needed only in one state on that variant. Derive labels, counts and disabled controls from the state.
2. Test the event sequence, including cancellation or a late callback, in [state-machines.ts](../tests/state-machines.ts). Run `npm test` for these checks plus real names, decks, geography and scoring.
3. Keep time, randomness, navigation, persistence and analytics outside pure transitions. Test observable behavior with `npm run test:browser`. Its scenarios include [routes](../tests/routes.ts), [flags](../tests/flags.ts), [history](../tests/history.ts), [keyboard](../tests/map-keyboard.ts) and [gestures](../tests/gestures.ts).
4. For changes crossing games or delivery formats, also run `npm run test:analytics` and `npm run test:offline`. Run `node tests/notices.ts` after building both outputs.
