# Research: App Shell

Checked on 2026-12-27 against the documentation and, where named, the source. Nothing was built or measured.

## Theme before the first frame

- **Decision**: CSS follows the device. A constant script in the head sets the choice of the visitor.
- **Rationale**: Pages for guests may be kept for all of them, so the server cannot render the theme. TanStack Router has `ScriptOnce` for this purpose. Its source shows that it
  renders a plain script on the server and nothing in the browser.
- **Alternatives**: Rendering the cookie on the server makes each page private. Setting the theme after the start of the application flashes.

## `light-dark()`

- **Decision**: Each color is defined once with both values.
- **Rationale**: The device and the choice are covered by `color-scheme` alone, without repeating the list for a media query and an attribute.
- **Alternatives**: Two lists of variables, one of them twice. They drift apart.
- **Assumed**: Tailwind CSS 4 passes the function through in `@theme`. The first task of the themes checks this. Otherwise the variables are defined outside of it.

## Cookie for preferences

- **Decision**: One readable cookie of the host, renewed on each visit.
- **Rationale**: The script in the head can read it before the first frame, and it has a lifetime that can be stated and tested.
- **Known limit**: Some browsers, such as Safari, are known to shorten the life of cookies that a script has set to about 7 days. The renewal helps everybody who comes
  back in time. This was not measured. The requirement allows a browser to forget earlier.
- **Alternatives**: `localStorage` has similar limits. An answer of the server that sets the cookie lasts longer and needs a request for each change. It can be added later without a
  change of the format.

## Texts

- **Decision**: Typed catalogs, as proposed in ADR-0037.
- **Rationale**: One language exists. A missing text or value does not compile.
- **Alternatives**: Paraglide and i18next, see the record.

## Language in the address

- **Decision**: The `rewrite` option of the router. Its documentation shows this use.
- **Rationale**: Routes do not know about languages, and links are right without help.
- **Alternatives**: An optional first segment in each route touches all routes.

## Finding texts outside of the catalogs

- **Decision**: `react/jsx-no-literals` of the installed Oxlint, and the test language for attributes.
- **Rationale**: The rule is in the list of the installed version. TypeScript 7 offers no comparable check, and a parser would be a new dependency.
- **Assumed**: The rule can be limited to directories with `overrides`, as the configuration already does for tests.

## Repetition after a lost connection

- **Decision**: `networkMode: "always"` and no repetition for mutations.
- **Rationale**: The documentation of TanStack Query describes that mutations without a connection are paused and resumed later. The shell must not send an action by itself.
- **Alternatives**: Keeping the default would buy something minutes after the visitor gave up.

## Parallax

- **Decision**: Scroll-driven animations of CSS, only where the browser has them.
- **Rationale**: No script runs while scrolling, and nothing depends on the effect.
- **Alternatives**: A listener for scrolling costs responsiveness. A library for animations serves nothing else.

## State of notices and preferences

- **Decision**: React context and `useSyncExternalStore`.
- **Rationale**: Two small stores do not need a dependency. Zustand is approved, but not installed.
