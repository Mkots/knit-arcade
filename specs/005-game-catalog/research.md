# Research: Game Catalog

What was read: the code of `find-game.server.ts`, `play.$gameId.tsx`, `game-protocol`, `app.ts` and `config.ts` in this repository, and the design documents. No new library is needed. The
statements on PostgreSQL and schema.org are from knowledge and not checked by an experiment. The tests of the feature prove those on locks.

## R1: The whole document as JSON, with columns for what is searched

**Decision**: `definition` is stored as `jsonb`. State, category and position are columns as well, written by the same statement.

**Rationale**: The platform always reads and replaces a definition as a whole. Comparing two `jsonb` values ignores the order of keys, which is what "same content" needs. 023 compares the same way.

**Alternatives**: a column for each field needs a migration for each new text. A hash of the text needs a canonical form.

## R2: All accepted versions are kept

**Decision**: `game_version` has each accepted version, and a session refers to one by its number.

**Rationale**: A new address or main version of the rules must not reach an open session. The number is small, and the answer stays right after a reload or a restart.

**Alternatives**: copying address and rules into each session repeats data of this module in 007. Refusing changes while sessions are open would block an administrator for up to 15 minutes, and
always for a popular game.

## R3: A shared lock decides between hiding and starting

**Decision**: `requirePlayableGame` reads the row with `for share`, a definition with `for update`.

**Rationale**: Starts do not wait for each other, and either the start or the new state commits first. Under `READ COMMITTED` a waiting reader sees the committed row afterwards.

**Alternatives**: reading without a lock lets a session start after the game was withdrawn. An exclusive lock lets all starts of one game wait for each other.

## R4: One language in each answer

**Decision**: The API answers in the language of the parameter `locale` and falls back to English for each text.

**Rationale**: 024 does the same for its content, so the web application has one way to ask. The copy in the web application has one entry for each address and language, and there is one language today.

**Alternatives**: all languages in each answer keep one copy, but every receiver would need the fallback.

## R5: One small copy in the memory of the web application

**Decision**: A function of our own keeps the last good answer for each address, fresh for 30 seconds and usable for 1 hour while the backend fails. Requests at the same moment share one read.

**Rationale**: About 100 addresses with 10 KB each. The rule "stale only on failure, and never older than 1 hour" is a few lines with a clock as argument.

**Alternatives**: Valkey is not reachable for the web application by design. TanStack Query keeps state for one request on the server. A proxy cache would also keep pages of players.

## R6: The choice travels in the state of the history

**Decision**: The launch panel navigates to `/play/{gameId}` with the `LaunchChoice` of 006 in the state of the history entry, not in the address.

**Rationale**: An address with a stake could be shared or opened again and would offer a charge that nobody chose. The key is made with the choice, so a repeated request of the play page is the same operation.
The state survives a reload of the same entry, and 007 then answers with the same session.

**Alternatives**: parameters in the address; a store on the client, which is lost by a reload.

## R7: Structured data

**Decision**: One `application/ld+json` block with the type `VideoGame` and the properties `name`, `description`, `url`, `image`, `genre`, `inLanguage`, `gamePlatform`, `playMode`. No `aggregateRating`, no
`offers`.

**Rationale**: It says what the page shows. Ratings do not exist, and a price of 0 would suggest that something is sold.

**Alternatives**: `WebApplication` in addition, which some search engines ask for before they show a special result. They then also ask for a rating.

## R8: Definitions without the CMS

**Decision**: A command for development and tests reads definitions from a file and calls the same functions as the route of 023. It is not part of the image of the API.

**Rationale**: 005 comes before 023, and every later feature needs a game in its tests.

**Alternatives**: rows written by the tests would pass by the rules under test.
