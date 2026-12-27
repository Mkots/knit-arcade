# Feature Specification: Game storage

**Feature Branch**: `claude/project-thread-hjueeq`

**Created**: 2026-12-27

**Status**: Draft. Designed, not implemented. Review by a person is open

**Input**: The brief of the owner: games can save through the SDK, and saved games are separated by player and game.

## Goal and Scope

A game may remember something about a player between visits, such as a journal, a finished tutorial or a chosen colour. The platform keeps one document for each player and each game.
The content belongs to the game, and nothing of value depends on it.

**In scope**: the saved document with its limits, revisions and format versions, protection against lost changes, deletion by the player, and its part in the
export and the deletion of an account.

**Out of scope**, with the owner of each:

| Subject | Owner |
|---|---|
| The functions of the SDK, the identity of the game in a frame, saving in demo mode | 006 game-integration |
| The state of a running game, results and scores | 022 game-server, 007 game-sessions |
| What a document contains, and its conversion to a newer format | Each game, first 020 dungeon-run |
| Sign-in, export and deletion of an account as a whole | 003 player-identity |

## Actors

- **Player**: owns the saved documents.
- **Game client**: writes and reads the content through the page of the platform. It is not trusted.
- **Game developer**: decides the format of the document and its version.

## Clarifications

### Session 2026-12-27

- Q: How many documents does a game have for each player? → A: One. A game that needs several slots puts them into it (decided by the design, delegated by the owner)
- Q: Who wins if two devices save? → A: The first one. The second is refused and gets the current document, and the game decides how to join them (decided by the design, delegated by the owner)
- Q: Who converts an old document? → A: The game, after loading. The platform does not understand the content (decided by the design, delegated by the owner)
- Q: What is left of a deleted document? → A: Only its revision, so that an open game cannot bring it back by accident (decided by the design, delegated by the owner)
- Q: Is a demo document taken over when a guest registers? → A: No. It is gone with the frame (decided by the design, delegated by the owner)
- Q: May an administrator read a saved document? → A: No. Nobody needs it, because nothing depends on it (decided by the design, delegated by the owner)
- Q: What happens to the documents of a game that is no longer offered? → A: They stay until the player or the account deletes them, but cannot be changed (decided by the design, delegated by the owner)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Find a saved game again (Priority: P1)

A player opens a game on another day or device and finds what the game remembered.

**Why this priority**: It is the purpose of the feature.

**Independent Test**: Save a document for one player and game, load it in another sign-in session, and compare. Then load it as another player and for another game.

**Acceptance Scenarios**:

1. **Given** a player without a saved document, **When** the game loads, **Then** it learns that there is none.
2. **Given** a saved document, **When** the game loads it on another device, **Then** it gets the same content with its format version and revision.
3. **Given** two players and two games, **When** each saves, **Then** nobody ever gets the document of another player or game.

---

### User Story 2 - Never lose a newer document (Priority: P1)

A player has a game open on two devices. An old copy does not silently replace a newer one.

**Why this priority**: A silent loss cannot be undone.

**Independent Test**: Load on two devices, save on both, and compare the answers and the stored document.

**Acceptance Scenarios**:

1. **Given** two devices with revision 4, **When** both save, **Then** one gets revision 5, and the other is refused and gets the document with revision 5.
2. **Given** a save whose answer was lost, **When** the game repeats it, **Then** it succeeds and the revision does not rise again.
3. **Given** a document in format 3, **When** an older version of the game saves format 2, **Then** it is refused and the document is unchanged.

---

### User Story 3 - Control the own data (Priority: P2)

A player sees which games saved something, and deletes it.

**Why this priority**: The data belongs to the player, but few will need this often.

**Independent Test**: Save for two games, delete one document, and look at the list and at both games.

**Acceptance Scenarios**:

1. **Given** documents of two games, **When** the player opens the list, **Then** it shows both games with size and time.
2. **Given** a document, **When** the player confirms its deletion, **Then** the game finds none at the next load, and the other game is unaffected.
3. **Given** documents of two games, **When** the player exports the account, **Then** both are in the export.

### Edge Cases

- A document has exactly 65 536 bytes: it is saved. With one byte more it is refused (FR-005).
- The document is a list, a text or not valid JSON: it is refused (FR-005).
- A document is nested so deeply that reading it costs too much: it is refused (FR-005).
- Two saves with the same expected revision arrive at the same instant: exactly one succeeds (FR-003).
- The first two saves of a player arrive at the same instant: exactly one succeeds with revision 1 (FR-003).
- A repeated save finds the same content, but in the meantime another device saved: it is a conflict (FR-004).
- A player deletes the document while the game is open: the next save of that game is a conflict and restores nothing (FR-009).
- A save has both a wrong revision and an older format: the answer is the conflict, because the game needs the current document first (FR-006).
- An old version of a game loads a document in a newer format: it gets it with its version and must not save. The platform refuses the save too (FR-006).
- A game saves on every move: after 5 saves it is slowed down, and the document that was saved last stays (FR-007).
- A game is hidden while a paid session is open: it can save until the end. A game that is no longer offered cannot (FR-008).
- A save arrives while the account is being deleted: either it is deleted with the account, or it is refused (FR-011).
- A player changes the document by hand and claims a high score: no score, reward or ranking changes (FR-010).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: One document for each player and game

`req:game-storage/fr-001#1`

The platform MUST keep at most one saved document for each pair of account and game. It MUST only give a document to the player whose account it belongs to, and only for the
game that it was saved for. Without a signed-in player it MUST refuse with `sign_in_required`.

Needs: impl, test, test:game-storage/fr-001-refused, req:player-identity/fr-007#*

#### FR-002: Loading

`req:game-storage/fr-002#1`

Loading MUST return the content that was saved last, its format version, its revision and the time of saving. If there is no document, it MUST return the
current revision without content, which is no error. The revision is 0 if there never was one.

Needs: impl, test

#### FR-003: Saving with an expected revision

`req:game-storage/fr-003#1`

Each save MUST name the revision that the game expects. If it is the current one, the platform MUST replace the whole document and raise the revision by 1. Otherwise it
MUST change nothing and MUST answer `storage_conflict` with the current document, its format version and its revision. Of several simultaneous saves
with the same expected revision, exactly one MUST succeed.

Needs: impl, test, test:game-storage/fr-003-race, test:game-storage/fr-003-first

#### FR-004: Repeated saves

`req:game-storage/fr-004#1`

If a save repeats the one that created the current revision, with the same expected revision, format version and content, the platform MUST answer it like the first one, and MUST
NOT raise the revision again.

Needs: impl, test, test:game-storage/fr-004-late

#### FR-005: Valid documents

`req:game-storage/fr-005#1`

A document MUST be a JSON object of at most 65 536 bytes, encoded as UTF-8 without optional white space, and MUST NOT be nested deeper than 32 levels. The platform MUST refuse a larger one with
`storage_too_large` and any other invalid one with `invalid_request`, and MUST NOT change what is stored.

Needs: impl, test, test:game-storage/fr-005-large, test:game-storage/fr-005-shape, test:game-storage/fr-005-depth

#### FR-006: Format versions

`req:game-storage/fr-006#1`

Each document MUST have a format version, an integer from 1 to 1 000 000 that the game decides. The platform MUST refuse a save whose format version is lower than the stored one
with `storage_format_outdated`. A conflict of revisions MUST be reported before an outdated format.

Needs: impl, test, test:game-storage/fr-006-order

#### FR-007: Rate of saves

`req:game-storage/fr-007#1`

The platform MUST accept saves for one account and game at a lasting rate of one in 2 seconds, with up to 5 at once after a pause. It MUST refuse further ones with
`rate_limited` and the time until the next one is accepted.

Needs: impl, test

#### FR-008: Games that may save

`req:game-storage/fr-008#1`

The platform MUST accept loads and saves only for a game that has the capability `storage` in the catalog and is published or hidden. For any other game it MUST refuse with
`not_found`, and MUST keep the documents that exist.

Needs: impl, test, req:game-catalog/fr-006#*

#### FR-009: List and deletion by the player

`req:game-storage/fr-009#1`

A player MUST be able to see for which games a document exists, with its size and the time of the last save, also for games that are no longer offered. After a confirmation
they MUST be able to delete each one for good. The deletion MUST raise the revision by 1, so that a save that expects a revision from before it is a conflict, also when the game saved again
in the meantime. The list MUST NOT show a deleted document, and the format version MUST start anew.

Needs: impl, test, test:game-storage/fr-009-stale, test:game-storage/fr-009-browser, test:game-storage/fr-009-empty, test:game-storage/fr-009-loading, test:game-storage/fr-009-keyboard

#### FR-010: No value from a document

`req:game-storage/fr-010#1`

Saving, changing, restoring or deleting a document MUST NOT change a balance, XP, a quest, an achievement, a ranking, an item or the result of a game session. The Game Server MUST NOT receive a document.

Needs: impl, test

#### FR-011: Export and deletion of an account

`req:game-storage/fr-011#1`

The export of an account MUST contain each saved document with its game, format version, revision and time. The deletion of an account MUST delete all its documents and revisions
in the same step, and no save may create one afterwards.

Needs: impl, test, test:game-storage/fr-011-race, req:player-identity/fr-016#*, req:player-identity/fr-017#*

#### FR-012: Private content

`req:game-storage/fr-012#1`

The content of a document MUST NOT appear in logs, in error reports, in public profiles or in the views of administrators.

Needs: impl, test

### Key Entities

- **Saved document**: The content that one game keeps for one player. It has a format version, a revision, a size and the time of the last save.
- **Format version**: Tells a game how to read the content. Only the game knows its meaning, and it never falls.
- **Revision**: Counts the saves and deletions of one document. It shows whether a copy is current.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: No lost document

`req:game-storage/sc-001#1`

When 2 devices of one player make 10 changes each to the same document at the same time, join them after each conflict and wait when they are slowed down, the final document contains all 20 changes.

Needs: test

#### SC-002: Largest document

`req:game-storage/sc-002#1`

A document of the greatest allowed size is saved and loaded back with equal content within 1 second on a development machine.

Needs: test

### Outcomes Checked by Hand

- **Conversion**: a released game reads a document that its version before saved, and keeps its content.

## Assumptions

- The page of the platform calls this feature for the game. A game itself never has access to it.
- Demo mode never reaches this feature. The page keeps a demo document in its memory.
- A document lives as long as its account. Backups keep a deleted one until their retention ends.
- A blocked player cannot sign in, so their documents are out of reach but kept.
- The limits are hypotheses. With 10 000 players and three full documents each, the data stays below 2 GB.
- The rate limit protects the server and not the document. Losing its counters only allows some more saves.
