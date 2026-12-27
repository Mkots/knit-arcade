# Research: Achievements

Checked on 2026-12-27: the documents of this repository, the schema and routes that exist, and the version of `fast-check` in the registry of npm (5.0.1). The feature chooses no library
of its own. Not checked: any measurement. Numbers about load are estimates.

## Values for each achievement, not general counters

- **Decision**: Store one value for each account, achievement and period.
- **Rationale**: Reading is one join, windows and minimum performances need no special case, and withdrawing leaves nothing half used.
- **Alternatives**: Counters for each metric that every achievement reads. They would count play from before the publication, but need one counter for each game, minimum and window.
  Computing everything from the sessions on each request needs no state, but the time of an unlock would be unknown, and long histories are read again and again.

## Counting starts with the acceptance

- **Decision**: Causes from before the first acceptance do not count.
- **Rationale**: One rule for all periods, no run over all accounts at the publication, no wave of rewards at once.
- **Alternatives**: Counting backwards from the stored sessions. Possible with `settledSessions` later, and a new requirement then.

## Events, not a participant of the settlement

- **Decision**: Consume the outbox, as [ADR-0033](../../.specify/memory/adr/0033-connect-modules-with-transaction-participants-and-an-outbox.md) proposes.
- **Rationale**: A failure here must not prevent a payout. The delay of a few seconds is accepted by FR-016.
- **Alternatives**: A participant would show the tier with the payout, and would lengthen the transaction that everything waits for.

## The lock of the account protects the state

- **Decision**: Take `lockAccount` first and no lock on own rows.
- **Rationale**: Rewards need the wallet, which comes before own rows in the order of locks. With the account locked, own rows can be read first without a risk.
- **Alternatives**: Locking the values, then the wallet, contradicts the order. Serializable isolation needs repetitions everywhere.

## One delivery for each participant of a tournament

- **Decision**: Use `accountsOf` of the [outbox](../007-game-sessions/contracts/domain-events.md#consuming), which makes one delivery for each account of an event.
- **Rationale**: Up to 1000 participants with rewards in one transaction would lock their accounts for seconds.
- **Alternatives**: A table of waiting causes in this module. The closing of a season would have to look into it as well.
- **Assumed**: `level.reached` names the source of the XP that caused it. Without that, a tier that comes through a level is only in the list and not with the result of a session.

## News by asking again

- **Decision**: The page of the game asks again by the one schedule of game-integration, after 1, 2, 4, 6 and 9 seconds. This feature only gives the query and the component.
- **Rationale**: Five small requests for each session, without a new channel, and nothing is announced twice. A tier that follows through a level still arrives within the schedule.
- **Alternatives**: Server-sent events keep a connection open for each player and need a path through the gateway. The connection to the Game Server must not know about rewards.

## First set in code

- **Decision**: The ten achievements are part of the release and go through the same checks as others.
- **Rationale**: The platform works before the content management exists, and tests know the data.
- **Alternatives**: Rows in a migration would bypass the checks. Entering them by hand after the first deployment is easily forgotten.
