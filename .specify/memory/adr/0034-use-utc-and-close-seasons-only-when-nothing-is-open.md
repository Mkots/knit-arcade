# ADR-0034 — Use UTC and close seasons only when nothing is open

**Status** Accepted

**Date** 2026-12-27

**Scope** apps/api

**Supersedes** None

## Context

Days, weeks and months decide about refills, quests, tournaments and seasons. A game that starts before midnight ends after it, and the multiplier of a new season depends on the final level of the old one.

## Decision

- All boundaries are in UTC, with the clock of the Platform API.
- Every effect belongs to the instant of its cause. For a paid session, this is its charge.
- The new season starts at once. The old one is closed when no session charged in it is open, all its tournaments are final, and then all its events are processed. Sessions normally end within 900 seconds after their charge, and later only after an interruption, so this is normally the case after about 20 minutes.
- Closing writes one result for each player in one transaction, and can be repeated, and fixes the multiplier for the whole new season.
- Stitches that were earned in the new season before that are granted with the smallest multiplier, and the difference is added when the season closes.

## Alternatives

- **The time zone of each player**: up to 26 hours in which two seasons are open, and a gain for whoever changes the zone.
- **Closing at midnight whatever is open**: results of running games would be lost or count for the wrong season.
- **A pause for all players during the closing**: simple, but half an hour without games each month.

## Consequences

- For many players the day changes in the afternoon or in the evening. The interface shows the boundary in local time.
- One event that cannot be processed delays the closing. This raises an alarm after an hour and never grants something wrong.

## Related requirements

This record supports `req:seasons/fr-001`, `req:seasons/fr-002`, `req:seasons/fr-005`, `req:seasons/fr-009`,
`req:daily-rewards/fr-001`, `req:daily-quests/fr-016` and `req:progression/fr-007`. They are in the specifications
[seasons](../../../specs/026-seasons/spec.md), [daily-rewards](../../../specs/014-daily-rewards/spec.md),
[daily-quests](../../../specs/013-daily-quests/spec.md), [progression](../../../specs/011-progression/spec.md).

## References

- [Stack: data](../stack.md#data)
