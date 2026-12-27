# Feature Specification: Engineering Foundation

**Feature Branch**: `initialization`

**Created**: 2026-12-25

**Status**: Implemented and verified by tests. Review by a person is open

**Input**: The project brief: initialize the technical and specification foundation of Knit Arcade, without games or business features.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Start working on the project (Priority: P1)

A contributor clones the repository and gets a working environment with the same versions as everybody else.

**Why this priority**: Nothing else can be built or judged without it.

**Independent Test**: Clone the repository on a clean machine, follow the README, and open the start page.

**Acceptance Scenarios**:

1. **Given** a clean checkout, **When** the contributor installs, **Then** exactly the committed dependency versions are used.
2. **Given** the local services are not running, **When** the contributor starts them, **Then** the database and the ephemeral store become healthy.
3. **Given** a setting is missing or wrong, **When** an application starts, **Then** it stops and names each wrong setting.

---

### User Story 2 - Reach a running platform (Priority: P1)

A visitor sees the Knit Arcade start page, and an operator can tell whether the platform can do its work.

**Why this priority**: It proves that the applications run together, and it is what each later feature extends.

**Independent Test**: Start the platform, open the start page, then stop the database and look again.

**Acceptance Scenarios**:

1. **Given** all services run, **When** a visitor opens the start page, **Then** they see the brand and that the platform is ready.
2. **Given** the backend is down, **When** a visitor opens the start page, **Then** the page still works and says that the platform is unavailable.
3. **Given** the database is down, **When** an operator asks for the readiness, **Then** the answer names the database.
4. **Given** a request is in progress, **When** the backend is told to stop, **Then** the request is answered before the backend exits.

---

### User Story 3 - Connect an independent game (Priority: P1)

A game developer deploys a game on its own origin. The platform loads it, and both sides agree on how to talk to each other.

**Why this priority**: Independent games are the central architectural promise. Everything about games relies on this connection.

**Independent Test**: Serve a small test application on another origin, open it inside of the platform, and exchange a request and a response.

**Acceptance Scenarios**:

1. **Given** a registered game, **When** a visitor opens it, **Then** the frame loads from the origin of the game and the connection is established.
2. **Given** a connected game, **When** it sends something that is not a valid message, **Then** it gets an error and stays connected.
3. **Given** a connected game, **When** the visitor closes it, **Then** the frame and everything that belongs to it are gone.
4. **Given** a game that only knows unsupported versions, **When** it connects, **Then** both sides end the attempt with a clear reason.
5. **Given** a running platform, **When** an operator registers a game, **Then** it can be opened without building or restarting the platform.

---

### User Story 4 - Change the database safely (Priority: P2)

A contributor changes the database schema with a migration, and the types in the code follow.

**Why this priority**: Every business feature starts with a schema. A silent difference between schema and code is expensive later.

**Independent Test**: Apply all migrations to an empty database twice, and compare the generated types with the committed ones.

**Acceptance Scenarios**:

1. **Given** an empty database, **When** the migrations run, **Then** the schema is complete, and running them again changes nothing.
2. **Given** a schema that differs from the committed types, **When** the types are checked, **Then** the check fails and says what to do.

---

### User Story 5 - Keep the rules without remembering them (Priority: P2)

A contributor who breaks a rule of the architecture learns it from a check, not from a review weeks later.

**Why this priority**: The rules protect the independence of games and the quality of a public reference.

**Independent Test**: Add a forbidden import, a secret or an undeclared test suite, and run the checks.

**Acceptance Scenarios**:

1. **Given** a forbidden import between two parts, **When** the architecture is checked, **Then** the check fails and names the import.
2. **Given** a secret in a file, **When** secrets are scanned, **Then** the scan fails.
3. **Given** a test suite that did not run, **When** the requirements are verified, **Then** there is no successful verdict.

### Edge Cases

- Several settings are wrong at once: all of them are named, without their values (FR-003).
- A dependency does not refuse but hangs: the readiness answers within a fixed time (FR-005).
- A stop signal arrives twice: the second one changes nothing (FR-006).
- A game reloads inside of its frame: it connects again within the same session (FR-010).
- A game connects without a version in common: the attempt ends for both sides (FR-011).
- A message arrives before the handshake, or in a version that was not agreed on: it is refused (FR-011, FR-012).
- Another window, or another origin in the same frame, imitates the game: it gets no answer (FR-013).
- A response arrives after its request timed out, or without a request: it is ignored (FR-016).
- The visitor closes the game while requests are open: they fail at once (FR-018).
- The game never connects: the host gives up after a fixed time (FR-016).
- A manifest names the origin of the platform itself: it is refused (FR-019).
- Two processes run the migrations at the same time: each migration is applied once (FR-021).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: Reproducible installation

`req:engineering-foundation/fr-001#1`

The repository MUST pin the runtime, the package manager and every dependency, and all places that name the version of the
runtime or of the package manager MUST agree.

Needs: impl, test

#### FR-002: Local services

`req:engineering-foundation/fr-002#1`

The repository MUST define the local database and the local ephemeral store with health checks. The ephemeral store MUST
keep nothing on disk, so that nobody relies on its data.

Needs: impl, test

#### FR-003: Validated configuration

`req:engineering-foundation/fr-003#1`

An application MUST refuse to start with an invalid configuration, and MUST name every invalid setting without showing its
value.

Needs: impl, test, test:engineering-foundation/fr-003-start, test:engineering-foundation/fr-003-web

#### FR-004: Liveness

`req:engineering-foundation/fr-004#1`

The backend MUST report that its process is alive, whatever the state of its dependencies is.

Needs: impl, test

#### FR-005: Readiness

`req:engineering-foundation/fr-005#1`

The backend MUST report itself as ready only while the database and the ephemeral store answer. Otherwise it MUST say that it
is not ready and name each failing dependency, within 3 seconds even if a dependency hangs.

Needs: impl, test, test:engineering-foundation/fr-005-unavailable, test:engineering-foundation/fr-005-hanging

#### FR-006: Graceful shutdown

`req:engineering-foundation/fr-006#1`

When the backend is told to stop, it MUST answer the requests in progress, close its connections and exit successfully. It MUST
exit after at most 10 seconds.

Needs: impl, test, test:engineering-foundation/fr-006-limits

#### FR-007: Start page

`req:engineering-foundation/fr-007#1`

The start page MUST show the brand without waiting for scripts, and MUST tell the visitor whether the platform is ready. It MUST
stay usable while the backend is unavailable.

Needs: impl, test, test:engineering-foundation/fr-007-unavailable, test:engineering-foundation/fr-007-phone

#### FR-008: Shared button

`req:engineering-foundation/fr-008#1`

The design system MUST offer a button that works with mouse and keyboard, shows its focus, has a sufficient contrast, and can be
viewed in isolation in the component catalog.

Needs: impl, test

#### FR-009: Uniform errors

`req:engineering-foundation/fr-009#1`

The backend MUST answer every request that fails in the application with a code, a message and the identifier of the request, and
MUST NOT reveal internal details of an unexpected error. A readiness that is not ready is an answer and no failed request.

Needs: impl, test

#### FR-010: Game connection

`req:engineering-foundation/fr-010#1`

A game in a frame from another origin MUST be able to connect to the platform. Both sides MUST then use the highest protocol
version that they have in common and the same session identifier. A game that connects again in the same frame MUST keep its
session.

Needs: impl, test, test:engineering-foundation/fr-010-browser, test:engineering-foundation/fr-010-highest

#### FR-011: Unsupported versions

`req:engineering-foundation/fr-011#1`

If there is no common protocol version, the platform MUST refuse the connection with an error that names the versions that it
supports. After the handshake, a message in another version than the agreed one MUST be refused.

Needs: impl, test, test:engineering-foundation/fr-011-browser

#### FR-012: Rejection of invalid messages

`req:engineering-foundation/fr-012#1`

Both sides MUST validate each message at run time. The platform MUST answer an invalid request that can be identified with an
error, MUST refuse requests before the handshake, and MUST keep an established connection usable.

Needs: impl, test, test:engineering-foundation/fr-012-browser

#### FR-013: Trusted senders

`req:engineering-foundation/fr-013#1`

Both sides MUST ignore messages that come from another window or another origin than the expected one, and MUST address each
message to exactly the expected origin.

Needs: impl, test

#### FR-014: Capabilities

`req:engineering-foundation/fr-014#1`

The platform MUST grant a game only those capabilities that the game requested and that its manifest declares, and MUST refuse a
request that needs another capability.

Needs: impl, test

#### FR-015: Matching responses

`req:engineering-foundation/fr-015#1`

Each response MUST reach the request that it answers, also if several requests are open and are answered in another order.

Needs: impl, test

#### FR-016: Time limits

`req:engineering-foundation/fr-016#1`

A request without an answer MUST fail after its time limit, and a later answer to it MUST be ignored. The platform MUST give up on
a game that does not connect within its time limit.

Needs: impl, test, test:engineering-foundation/fr-016-handshake

#### FR-017: Unknown messages

`req:engineering-foundation/fr-017#1`

The platform MUST answer a request with an unknown method with an error of its own kind. A game MUST ignore events that it does not
know, so that the platform can add some.

Needs: impl, test

#### FR-018: Cleanup

`req:engineering-foundation/fr-018#1`

When a game is closed, the platform MUST tell the game, remove the frame, and stop listening. Requests that are open MUST fail at
once, and no message may be handled afterwards.

Needs: impl, test, test:engineering-foundation/fr-018-browser

#### FR-019: Registration at run time

`req:engineering-foundation/fr-019#1`

An operator MUST be able to register a game without building or restarting the platform. The platform MUST refuse a game whose
manifest is invalid, whose origin is not trusted, or whose origin is that of the platform.

Needs: impl, test, test:engineering-foundation/fr-019-refused

#### FR-020: No credentials for games

`req:engineering-foundation/fr-020#2`

The platform MUST NOT give a game anything but the address of the platform's origin, the protocol version, the session identifier,
the granted capabilities, and the data that a function of a granted capability defines. It MUST NOT give a game a credential or data
that identifies the player.

Needs: impl, test, test:engineering-foundation/fr-020-browser

#### FR-021: Migrations

`req:engineering-foundation/fr-021#1`

One command MUST bring a database to the current schema. Repeating it MUST change nothing, and running it several times at once
MUST apply each migration once.

Needs: impl, test

#### FR-022: Types that match the schema

`req:engineering-foundation/fr-022#1`

A check MUST fail if the committed database types differ from the migrated schema.

Needs: impl, test, test:engineering-foundation/fr-022-drift

#### FR-023: Enforced boundaries

`req:engineering-foundation/fr-023#1`

A check MUST fail on an import that breaks an architectural boundary: between games, between games and applications, from
shared packages to applications, from the web application to the database, between the two ends of the game connection, from
the protocol to either end or to a user interface framework, of a game engine outside of games, and in a cycle.

Needs: impl, test

#### FR-024: Fresh results

`req:engineering-foundation/fr-024#1`

The task runner MUST NOT take tasks with side effects, or tasks whose reports are evidence, from a cache.

Needs: test

#### FR-025: Complete evidence

`req:engineering-foundation/fr-025#1`

Every test suite MUST be declared as an expected source of evidence, so that verification fails if its report is missing.

Needs: impl, test

#### FR-026: Secret detection

`req:engineering-foundation/fr-026#1`

A check MUST fail if a file contains a secret, and MUST pass on the examples that the repository documents.

Needs: impl, test

#### FR-027: Designed requirements

`req:engineering-foundation/fr-027#1`

A specification MAY mark a whole feature, or single requirements by name, as not implemented yet. The checks of links and of evidence MUST NOT
demand code and tests of a marked requirement. They MUST demand both of every other requirement, and MUST fail if a marked requirement has
code or a test, if a mark names no requirement, or if a marked requirement has any other defect.

Needs: impl, test, test:engineering-foundation/fr-027-refused

### Key Entities

- **Game manifest**: Describes a game to the platform: identifier, title, address, protocol versions and capabilities.
- **Game session**: The time between opening and closing a game. It has an opaque identifier and one of the states loading,
  connected, closed or failed.
- **Protocol message**: A request, a response or an event with an identifier and a protocol version.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: Fast connection

`req:engineering-foundation/sc-001#1`

A game on the same machine is connected within 5 seconds after the visitor opened it.

Needs: test

#### SC-002: Accessible pages

`req:engineering-foundation/sc-002#1`

An automated accessibility check finds no violation of WCAG 2.2 level A or AA on the start page and on the page of a game.

Needs: test

### Outcomes Checked by Hand

- **Start of work**: a contributor with Docker and pnpm reaches the running start page with at most six commands.
- **Scope**: the repository contains no game and no business feature.

## Assumptions

- The brief of the project approves the technologies and the architecture. They are recorded in the
  [stack](../../.specify/memory/stack.md) and in the decision records.
- Games come from operators whom the platform knows. A public marketplace for games is out of scope.
- The connection only offers what is needed to prove it: the handshake, one diagnostic request and the end of the session. Functions
  for games follow with the features that need them.
- Registration means a file that an operator controls. The game catalog replaces it in a later feature.
- Production deployment is out of scope.
