# Implementation Plan: App Shell

**Branch**: `claude/project-thread-hjueeq` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

> **State**: implemented except for the account area and the notice of the operator. The open tasks are in [tasks.md](./tasks.md).

## Summary

The root route of the web application gets a layout with header, navigation and `<main>`. `packages/ui` gets the colors of both themes and the
parts without texts: dialog, notices, states of a section, mascot. The web application adds texts, formats, preferences and data. Preferences
are applied in the browser by one small script in the head, so that a page is the same for every guest. No service, table or library is added.

## Technical Context

**Language/Version**: TypeScript 7, React 19, CSS

**Primary Dependencies**: TanStack Start, Router and Query, Tailwind CSS 4, Ladle. All of them are installed. No new dependency

**Storage**: One cookie in the browser. See [data-model.md](./data-model.md). Nothing in PostgreSQL or Valkey

**Testing**: Vitest next to the code in `apps/web` and `packages/ui`, `tests/tooling` for the check of texts, Playwright with axe for everything
that a visitor sees

**Target Platform**: Current browsers. Chromium is tested, on a desktop and on a phone

**Project Type**: Part of the web application and a shared package

**Performance Goals**: The shell adds at most 25 KB of compressed scripts to a page, so that the budgets of
[platform-quality](../028-platform-quality/spec.md) leave room for the content. The script in the head is at most 1 KB

**Constraints**: The response for a guest does not depend on a preference. No layout shift from navigation, notice or preferences

**Stack and decisions**: [platform](../../.specify/memory/stack.md#platform), [web](../../.specify/memory/stack.md#web),
[testing](../../.specify/memory/stack.md#testing), [quality](../../.specify/memory/stack.md#quality).
Accepted: [ADR-0003](../../.specify/memory/adr/0003-render-the-web-application-with-tanstack-start.md),
[ADR-0010](../../.specify/memory/adr/0010-test-in-four-layers-with-real-dependencies.md),
[ADR-0011](../../.specify/memory/adr/0011-enforce-architecture-with-fallow-and-quality-with-the-oxc.md),
[ADR-0012](../../.specify/memory/adr/0012-develop-from-specifications-with-specknit.md).
**Proposed, needs acceptance by the owner before implementation**:
[ADR-0037](../../.specify/memory/adr/0037-localize-with-typed-catalogs-and-the-functions-of-the.md)

**Scale/Scope**: About 20 pages, 9 destinations, one language and one test language

## Constitution Check

*Checked before the research and again after the design. The text in force is version 1.0.0. This feature does not need the proposed
amendment 2.0.0.*

| Principle | Result |
|---|---|
| I. Specification First | Passes. 22 requirements and 3 success criteria, edge cases decided in the specification |
| II. Verification Is Evidence | Passes. `packages/ui` gets a report of its own, which is added to `specknit.toml` |
| III. Modular by Capability | Passes. `packages/ui` keeps one purpose: parts of the interface without texts and data |
| IV. Server Authority | Passes. The shell shows balances and the end of boosters, and decides nothing about them |
| V. Games Are Independent and Untrusted | Passes. The cookie belongs to the host of the platform and never reaches the origin of a game |
| VI. Strict and Explicit TypeScript | Passes. The catalogs are typed. The cookie and all answers are checked at run time |
| VII. Accessible, Server-Rendered Interfaces | Passes. The layout is rendered on the server and stays useful while a service is down. Balances live in TanStack Query only |

## Design

### Layout

`__root.tsx` renders the document, the script in the head and `AppShell`. The shell owns the only `<main id="content">`. Pages render their content
with exactly one `<h1>`. The existing pages lose their own `<main>`.

```text
skip link
offline message (role status)
header: name, balances, boosters, account or sign-in, menu
notice of the operator
sidebar | main
bar at the bottom
region for notices
```

- `destinations.ts` is the only list of destinations, with name, symbol, route and place. Bar, menu and sidebar are made from it.
- The account menu in the header of a player leads to `/progress` (progression) and `/account` (player-identity). `/rewards` links to `/progress` as well.
- Some pages are no destination and are reached from others: `/sessions` and `/sessions/{id}` (game-sessions) from the wallet and the page of a game, and the
  page of the season (seasons) from the rankings. They use the same layout, and no entry is marked.
- Bar, menu button and sidebar are always in the document. CSS shows one form at 1024 pixels with `display: none` for the other. Nothing is
  mounted again, which gives the case "The window goes from 1100 to 900 pixels while a field contains text".
- A route says with `staticData.playPage` that it is the play page. The shell then hides the bar. The page has its own way back.
- The current entry has `aria-current="page"`, a filled symbol and a line.
- Below 480 pixels, boosters are in a second row of the header, only while one is active.
- The footer belongs to lobby-content, which puts it below the content.

### Themes

`packages/ui/src/theme.css` keeps its names and defines each color once with `light-dark()`. `:root` has `color-scheme: light dark` and so follows the
device without a script. `data-theme="light"` or `"dark"` on `<html>` sets one of both.

| Name | Use | Light | Dark |
|---|---|---|---|
| wool | Page, and text on accents | `#fbf4e6` | `#211913` |
| linen | Surface | `#f0e3cb` | `#33281f` |
| ink | Text, ring of the focus | `#3b2a20` | `#f6ead6` |
| bark | Secondary text | `#6b4f3d` | `#d3bfa6` |
| berry | Accent, links, buttons | `#a8324a` | `#f08a9d` |
| berry-deep | Accent under the pointer | `#86253a` | `#f7a9b7` |
| moss | Success | `#3f6b3a` | `#9ccb92` |
| honey | Warning | `#7d5210` | `#ecbd62` |
| ember | Failure | `#a3341b` | `#ff9d80` |
| seam | Borders of controls | `#8a6f5a` | `#9d836c` |

The lowest contrast of a text color on wool or linen is 4.90 in the light theme (moss on linen) and 6.03 in the dark one (berry on linen). For seam
it is 3.68 and 4.03. The numbers were calculated with the formula of WCAG 2.2 for this plan. Text on an accent is always wool. The existing button uses
white, which is not readable in the dark theme, and changes to wool.

A season theme sets `data-season` on the element that shows the season, and changes only `season` and `season-soft`:

| Season theme | Accent light | Soft light | Accent dark | Soft dark | Lowest contrast light / dark |
|---|---|---|---|---|---|
| classic | `#a8324a` | `#f3d9d3` | `#f08a9d` | `#4a2a30` | 4.87 / 5.30 |
| spring | `#3f6b3a` | `#dfe8cd` | `#9ccb92` | `#2c3d29` | 4.90 / 6.29 |
| summer | `#8a5200` | `#f8e2b0` | `#f0be5e` | `#46361a` | 5.02 / 6.78 |
| autumn | `#9c4112` | `#f5d9c0` | `#f5a273` | `#4b2e1e` | 4.90 / 6.03 |
| winter | `#2f5f86` | `#d8e6ee` | `#93c1e4` | `#24394a` | 5.31 / 6.25 |

The accent is checked on wool, linen and its soft background, and ink on the soft background. An unknown season theme looks like classic.

### Visual rules

The tokens are in `theme.css`. A page uses only these steps, so that pages of different features look alike.

| Rule | Values |
|---|---|
| Radius | 8 px for fields and small marks, 20 px (`patch`, as today) for cards, buttons and dialogs, round for avatars |
| Spacing | Multiples of 4 px. Inside of a card 16 px, from 1024 px on 24 px. Between sections 32 px and 48 px |
| Type scale | 14, 16, 18, 22, 28 and 36 px, given in `rem`. Text is 16 px with a line height of 1.5, headings 1.2. Only the five labels of the bar use 12 px |
| Width of the content | At most 1200 px, running text at most 70 characters |
| Shadow | One, for cards, dialogs and the open menu |

| Decoration | How | Where |
|---|---|---|
| Stitched edge | `stitched` in `decoration.css`: `::before` with a dashed border, 8 px inside of the edge | Cards and dialogs, never fields or rows of a table |
| Knitted band | `<KnittedBand>`: a repeated original pattern as a mask over the color berry, 8 px high | Once, under the header |
| Yarn line | `<YarnLine>`: a repeated wave as a mask over the color seam, 8 px high | Between sections of a page |

The two elements have `aria-hidden="true"`, and all three have `pointer-events: none`. Text keeps the inner spacing of its card and so never touches the stitches, and the contrasts of the
theme are not affected. `forced-colors: active` hides all three: "The device forces its own colors". The utility `stitched` uses the outline today, which the focus needs in
this mode. It therefore changes to `::before`, and the focus becomes a real outline instead of a shadow. The two patterns are parts of the CSS and together at most 2 KB.

### Preferences and the first frame

`preferences.ts` reads, checks and writes the cookie. It offers `usePreferences()` with the choices, and `useEffectivePreferences()` with
`{ locale, theme: "light" | "dark", sound, reducedMotion }`, which game-integration passes on to a game.

1. The server renders every page without any preference. It never reads the cookie.
2. A constant script in the head, rendered with `ScriptOnce`, reads the cookie before the body is parsed. It sets `data-theme`, `data-motion` and
   `data-sidebar` on `<html>` if the values are in the closed lists. This produces the case "A cache answers a guest with the dark theme with a page
   kept from a guest with the light theme". `<html>` has `suppressHydrationWarning`.
3. After the start, the application renews the cookie for 365 days.
4. A choice changes the attribute and the state of the open page first, then the cookie. If the cookie cannot be written, the choice stays for this
   page: "The browser refuses to store preferences".
5. Each value is checked alone against its list, so "The stored preferences have the theme purple and sound off" keeps the sound off.

Controls that show a preference, such as the switches on the settings page, get their state after the start of the application. Until then they are
disabled and keep their size. A future policy for scripts can allow the script in the head by its hash, because its text never changes. A nonce does not
work together with pages that are kept.

### Account area

- The loader of the root asks the feature of player-identity whether the request belongs to a player. For a player it reads `/v1/wallet` and `/v1/boosters` in
  parallel and waits at most 1 second. What is not there by then is loaded by the browser. The area has a fixed height.
- Balances live in TanStack Query under the keys that the wallet and the daily rewards export. A feature that changes a balance invalidates
  these keys. The window getting the focus and a page that returns from the memory of the browser do so as well.
- If the last request failed, the header shows the unavailable state, also if an older value exists: "A player opens a page while the wallet does not answer".
- An answer 401 `sign_in_required` to any request means that the visitor is a guest now. The shell reports it to player-identity, which owns every change of the player in an open page: it clears the
  data of TanStack Query and loads the page again.
- `short-number.ts` rounds down to one decimal: "A player with 1234567 beads opens a page on a phone".
- The answer about boosters has the end of each and the time of the backend. The remaining time is `end - backend time`, less what `performance.now()`
  counted since the answer. The clock of the device is not used: "The clock of the device is 1 hour ahead and a booster ends in 2 hours". It is calculated
  every 30 seconds and rounded up to minutes. At 0 the booster is removed and the query is repeated: "A booster ends while the page stays open".

### Keyboard, focus and change of the page

- Native elements only. The skip link is the first element and becomes visible with the focus.
- `page-change.tsx` listens to the router. When the path changed, it moves the focus to the `<h1>` (`tabindex="-1"`) and writes the title into a polite live
  region. A change of the search or the hash moves nothing. The position is restored by `scrollRestoration` of the router, which is active already.
- `Dialog` uses `<dialog>` with `showModal()`. The browser keeps the focus inside, makes the rest inert and closes with Escape. Before closing, the component
  checks that the opener is still in the document, and otherwise focuses `<main>`: "The element that opened a dialog is gone when the dialog closes".

### Notices

A React context holds a queue. The region with `role="status"` always exists, shows the first three and announces each once. The next one appears when
one is closed: "Five notices arrive at once". A change of the path empties the queue. The region is above the bar at the bottom and never covers the
element with the focus.

### Sections and failures

`<Section>` takes a query and renders one of its states. It never throws, so other sections are not affected. The error boundary of the page stays for mistakes in
the code.

| State | When | Mood | Content |
|---|---|---|---|
| Waiting | Up to 200 ms | none | Empty space of the later size |
| Loading | From 200 ms on | thinking | Placeholder, `aria-busy` |
| Ready, empty | Answer | none, sleeping | Content, or text and next step |
| Unavailable | No answer, 502, 503, 504 | sad | Service is not there at the moment, button |
| Closed | 503 with `part_closed` | sleeping | The part is closed for now, button |
| Failed | Any other failure | sad | Text for the code, button |

- Every request of a section gets a signal that ends it 10 seconds after its first attempt, including one repetition: "A section gets no answer for 10
  seconds".
- `texts/errors.ts` maps the stable codes of the [registry](../../docs/design/contracts.md#shared-rules) and those of each feature to texts. An unknown code leads to the
  general text with `requestId` and the contact address, and is reported once to the error tracking: "The backend answers with the unknown code yarn_tangled".

### Lost connection

The shell follows the events `online` and `offline` of the browser, through the same source as TanStack Query. A request without an answer alone does not prove a lost
connection, so its section only says that the service is unavailable. Queries keep the network mode of TanStack Query and load again when the
connection returns. Mutations would be paused and sent later by default. The shell therefore sets `networkMode: "always"` and `retry: false` for them in `router.tsx`, so that
"The connection is lost after an action was sent and returns 5 seconds later" sends it once. Features that repeat with an `Idempotency-Key` do it explicitly.
`ActionButton` gets `aria-disabled` and a reason while the connection is lost.

### Mascot and motion

- `Mascot` renders an `<img alt="">` with fixed measures from one of five SVG files. After an error of loading it stays empty: "The picture of the mascot cannot be
  loaded". The pictures have an outline that is visible in both themes.
- Durations are two values in the theme: 150 and 250 milliseconds. Only `transform` and `opacity` are animated.
- The class `lift` moves a card by 4 pixels in 150 milliseconds on hover and focus. game-catalog uses it for covers, lobby-content uses `Parallax` for the picture of a banner.
- `Parallax` uses scroll-driven animations of CSS inside of `@supports`, with a way of 12 pixels. A layer has no text or controls, but may be a picture with an
  alternative text, such as that of a banner. A browser without them shows the layers standing still.
- One rule for `prefers-reduced-motion: reduce` and one for `data-motion="reduced"` switch off animations, transitions and parallax. A running
  animation is thereby at its end.

### Texts and languages

- `texts/<area>.ts` has the English texts of one area and optional translations. The type of the English object is the type of all others, whose entries may be
  missing. `useTexts(area)` puts the language of the page over English.
- A text with values is a function. It uses `formatsFor(language)` of the language in which it is written, so an English fallback keeps English plural
  forms and numbers.
- `packages/ui` has no texts. It gets them as properties.
- `languages.ts` lists the offered languages: only `en`. The `rewrite` option of the router removes the language from the address on the way in and adds it
  on the way out. An unknown one stays part of the path and matches no route: "The address starts with the language xx that is not offered".
- Oxlint's rule `react/jsx-no-literals` finds visible texts in `apps/web` and `packages/ui`, except in stories and tests. Names for assistive technology in
  attributes are found by the test language.
- **Test language** `en-XA`: puts each English text between `⟦` and `⟧` and leaves out one text on purpose. It and the page `/test/parts` with every shared part exist only
  if the setting `WEB_TEST_PAGES` is `true`. The start is refused if this is combined with the environment `production`.

### Numbers and times

`formats.ts` wraps `Intl` and takes language and time zone as arguments. `<Instant>` renders UTC with the word UTC on the server and in the first pass of
the browser, and the local time afterwards. For the end of an interval both are always there. Since Node.js and a browser may write a time with different spaces, `<time>` has
`suppressHydrationWarning`.

### Notice and contact of the operator

The loader of the root reads `GET /v1/site?locale=<language of the page>` of [lobby-content](../024-lobby-content/contracts/http-api.md) with a time limit of 1 second, through the store of that
feature, which may still have an earlier answer. The answer is part of the page, so nothing moves. The rest is about having neither. A failure, an invalid answer and
an empty notice all lead to a page without it. React renders the notice as text.

### Failure, transition and observation

- **Platform API down**: navigation, texts, theme and settings work. The account area is unavailable, sections say so. **Valkey empty**: no effect.
- **Transition**: the names of the existing colors stay. The start page and the play page move into the layout with this feature. For a destination whose feature does not
  exist yet, a small page says that it is not open yet. Its owner replaces the file. The health check of the web container uses `/live`, which
  lobby-content adds. It answers without the layout, so a failure of the shell or of the API does not restart the container. The tests of 001 for the start page keep their meaning.
- **Observation**: unknown codes of errors and failures of the boundary go to the error tracking without data of the visitor. There are no other metrics. Field measurement
  belongs to platform-quality.

### Parts for other features

| Part | From | Used by |
|---|---|---|
| Colors and visual rules, `Button`, `Dialog`, `Mascot`, `Skeleton`, `Parallax`, `lift`, `stitched`, `YarnLine` | `@knit-arcade/ui` | all |
| `Section`, `ActionButton`, `useNotices()` | `apps/web/src/features/app-shell` | all |
| `useEffectivePreferences()` | `apps/web/src/features/preferences` | game-integration |
| `useTexts()`, `Instant`, `formatsFor()` | `apps/web/src/features/language` | all |

## Test Strategy

| Layer | What is observed | Data, time, isolation |
|---|---|---|
| Unit, `packages/ui` | Contrast of every pair, read from `theme.css` | The file itself |
| Unit, `apps/web` | Formats, short numbers, remaining time, reading of the cookie, fallback of texts, notices without rendering | Clock, language and time zone are arguments |
| Tooling | The lint rule fails for a page with a text and names the line | A file in a temporary directory |
| Browser | Everything else, in both projects. Widths are set by the test where the width is the subject | A new browser context for each test. Clock of Playwright for 200 ms, 10 seconds and boosters. Answers of `/test/data` are given by the test |
| Browser with API | Header of a player and notice of the operator | Test accounts and settings in the real API. A small proxy before the API lets chosen paths fail |

The first frame is observed with all scripts of the application blocked, so that only the document, its CSS and the script in the head can act. Reduced motion is
observed through the running animations of the document. Decorations are observed through the computed style of their elements, the accessibility tree, and an emulated device with forced colors. No visual comparison of pictures is used.

## Project Structure

### Documentation (this feature)

```text
specs/025-app-shell/
├── spec.md
├── checklists/requirements.md
├── edges.md
├── scenarios.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
└── tasks.md
```

There is no `contracts/` directory: the feature has no interface between processes. The parts for other features are listed above.

### Source Code (repository root)

```text
packages/ui/
├── vitest.config.ts
└── src/
    ├── theme.css, theme.test.ts
    ├── button.tsx, dialog.tsx, notice-list.tsx, skeleton.tsx, section-state.tsx
    ├── mascot.tsx, mascot/{happy,sad,thinking,sleeping,cheering}.svg
    ├── parallax.tsx, motion.css, reduced-motion.css, symbols.tsx
    ├── decoration.css, knitted-band.tsx, yarn-line.tsx
    └── *.stories.tsx
apps/web/src/
├── features/app-shell/      # layout, navigation, account area, page change, notices, sections, connection
├── features/preferences/    # cookie, script in the head, settings
├── features/language/       # languages, texts, formats, instant, test language
├── texts/                   # shell.ts, errors.ts, settings.ts, and one file for each area
└── routes/                  # __root.tsx, settings.tsx, test.parts.tsx, pages that are not open yet
tests/tooling/src/texts.test.ts
tests/e2e/src/shell-*.spec.ts, api-proxy.ts
```

**Structure Decision**: Parts without texts and data go to `packages/ui`, because pages of other features use them. Everything that knows routes, texts or
requests stays in `apps/web`. The CMS keeps the interface of Payload and uses none of it.

## Complexity Tracking

No principle is violated. Two points are worth a look in a review:

| Point | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| A script in the head | The first frame needs the theme, and the page must be the same for all guests | The server cannot know the theme without making pages of guests different |
| Test language and test page in the production build | The tests run against the build that is released | A separate build would test something else. Both are closed without the setting |
