# Research: Game integration

Checked on 2026-12-27: the existing code of `packages/game-host`, `packages/game-sdk` and `packages/game-protocol`, the versions in `pnpm-workspace.yaml`, and the documentation of
Playwright for `page.routeWebSocket`. Everything marked as assumed was not tried.

## Relay in the page

- **Decision**: the page holds the connection to the Game Server, and passes commands and views on without understanding them.
- **Rationale**: no ticket reaches a game, and the frame needs no network access to the platform. This is the proposal of ADR-0027.
- **Alternatives**: a direct connection of the game saves one hop, but needs a ticket in code that is not trusted.

## Where the logic lives

- **Decision**: state machine, limits, purchases and demo storage are plain TypeScript in `packages/game-host`. The web application passes in functions for HTTP, for the confirmation and for preferences.
- **Rationale**: the standalone page of the Game Server needs the same logic without the web application, and the rules can be tested without a browser.
- **Alternatives**: React hooks in `apps/web` would have to be written twice.

## Numbers of commands

- **Decision**: the page numbers what it passes on, and maps the numbers back to the `seq` of the game.
- **Rationale**: a command that the page refuses would otherwise be a gap for the Game Server. A reloaded game can start again at 1.
- **Alternatives**: passing the numbers through makes each refused command cost a full state.

## Conflict as a result

- **Decision**: `storage.save` answers a conflict with `saved: false` and the current document, not with an error.
- **Rationale**: a conflict is an expected outcome, and the error of the envelope has no place for a document.
- **Alternatives**: an extra field in the error, which older SDKs drop.

## Confirmation outside of the frame

- **Decision**: a native `<dialog>` opened as a modal by the shared dialog of the app shell. The frame has no box (`display: none`) while the question is open.
- **Rationale**: a modal dialog makes the rest of the page inert, and focus and Escape work without a library. The delay of 500 milliseconds and the focus on refusing stop a
  game from placing its own button where the confirmation will appear.
- **Measured** on 2026-12-27 in Chromium: neither a modal dialog nor `inert` stops a game that calls `focus()` itself. Its frame then gets every key, and the dialog none. `visibility: hidden`, `content-visibility`
  and taking the focus back at once do not help either. A frame of the same site without a box cannot take the focus, and its place in the page stays. The end-to-end test of FR-011 checks it.
- **Limit**: a frame of another site can still take the focus in Chromium. All games of the platform run on subdomains of its own site.
- **Alternatives**: a separate window or page would interrupt the game.

## Restrictions of the frame

- **Decision**: keep `sandbox="allow-scripts allow-same-origin"` as it is, and add an `allow` attribute that denies camera, microphone, geolocation, clipboard and payment.
- **Rationale**: without the other tokens, navigation of the page, windows, dialogs and downloads are blocked already. `allow-same-origin` gives the game its own origin, which the check of senders needs. It
  is safe because a game never has the origin of the platform.
- **Alternatives**: an opaque origin cannot be addressed exactly.

## Choice of the stake

- **Decision**: the launch panel hands the choice over in the state of the browser history, together with the operation key. The panel of the catalog is designed the same way.
- **Rationale**: a link cannot contain it, so nobody can be made to pay by a link. The state survives a reload, and the key then finds the same session.
- **Alternatives**: parameters in the address need another confirmation. A shared store in memory is lost at a reload.

## Parts of the result

- **Decision**: the page composes the components of game-sessions, progression, daily-quests and achievements, and owns the only schedule.
- **Rationale**: parts that ask and announce on their own tell assistive technology the same news twice.
- **Alternatives considered**: one rhythm for each feature, or a component of this feature that repeats their texts.

## Tests without a Game Server

- **Decision**: contract tests use a stand-in for the transport. Browser tests replace the WebSocket with `page.routeWebSocket`.
- **Rationale**: Playwright answers a routed socket itself when no server is connected, so the feature can be built before the Game Server. The installed version is 1.66.1.
- **Alternatives**: a small WebSocket server in the tests is another process to manage. The real Game Server is used in the end-to-end tests of the games.
