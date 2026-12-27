# Scenarios: Player Profile

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What visitors, owners and operators see, and which tests show it. The second table has the edge cases of [edges.md](./edges.md).

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| A guest sees the public profile with exactly the allowed fields | success | yes | FR-004 | contracts/http-api.md | test:player-profile/fr-004 |  | no |
| A new player has the default appearance | success | yes | FR-001 | contracts/http-api.md | test:player-profile/fr-001 |  | no |
| A saved combination is on the public profile | success | yes | FR-002 | contracts/http-api.md | test:player-profile/fr-002 |  | no |
| An item that is not owned is refused | authorization | yes | FR-003 | contracts/http-api.md | test:player-profile/fr-003 |  | no |
| The level of the current season is shown | success | yes | FR-005 | contracts/http-api.md | test:player-profile/fr-005 |  | no |
| Guest, other player and owner get the same profile | authorization | yes | FR-006 | contracts/http-api.md | test:player-profile/fr-006 |  | no |
| Unknown, blocked and deleted players look the same | authorization | yes | FR-007 | contracts/http-api.md | test:player-profile/fr-007 |  | no |
| Each played game has its three numbers | success | yes | FR-008 | contracts/http-api.md | test:player-profile/fr-008 |  | no |
| A settled session is counted within 10 seconds | success | yes | FR-009 |  | test:player-profile/fr-009 |  | no |
| A rebuild gives the same statistics | success | yes | FR-010 |  | test:player-profile/fr-010 |  | no |
| The history shows places, 10 on each page | success | yes | FR-011 | contracts/http-api.md | test:player-profile/fr-011 |  | no |
| The highest tier of each achievement is shown | success | yes | FR-012 | contracts/http-api.md | test:player-profile/fr-012 |  | no |
| A selection is previewed and then saved | success | yes | FR-013 | contracts/http-api.md | test:player-profile/fr-013 |  | no |
| A guest reads what a profile offers and comes back after signing in | authorization | yes | FR-018 |  | test:player-profile/fr-018 |  | no |
| The editor works with the keyboard alone | keyboard | yes | FR-013 |  | test:player-profile/fr-013-keyboard |  | no |
| The editor works at 320 pixels | mobile | yes | FR-013 |  | test:player-profile/fr-013-mobile | phone | no |
| A selection stays after saving failed | validation | yes | FR-013 | contracts/http-api.md | test:player-profile/fr-013-failure |  | no |
| Search engines are told not to index a profile | success | yes | FR-014 |  | test:player-profile/fr-014 |  | no |
| A failed part offers another try while the others are shown | success | yes | FR-015 | contracts/http-api.md | test:player-profile/fr-015 |  | no |
| A slow profile shows a placeholder | loading | yes | FR-015 |  | test:player-profile/fr-015-loading |  | no |
| A player without sessions, tournaments and achievements | empty | yes | FR-004 | contracts/http-api.md | test:player-profile/fr-004-empty |  | no |
| Export contains the profile, and deletion removes it | success | yes | FR-016 |  | test:player-profile/fr-016 |  | no |
| A list of 100 players gets its appearances with one request | success | yes | FR-017 |  | test:player-profile/fr-017 |  | no |
| No private value is on the page | authorization | yes | SC-001 | contracts/http-api.md | test:player-profile/sc-001 |  | no |
| A new appearance is visible at once | success | yes | SC-002 | contracts/http-api.md | test:player-profile/sc-002 |  | no |
| Statistics are exact for 1000 random sessions | success | yes | SC-003 |  | test:player-profile/sc-003 |  | no |

## Edge cases

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| Save two different appearances at the same time | concurrency | yes | FR-002 |  | test:player-profile/fr-002-tabs | | no |
| Equip an avatar in the place of the frame | boundary | yes | FR-003 |  | test:player-profile/fr-003-place | | no |
| Save an owned avatar together with a frame that is not owned | boundary | yes | FR-003 |  | test:player-profile/fr-003-whole | | no |
| Open a profile in the first minute of a new season | boundary | yes | FR-005 |  | test:player-profile/fr-005-season | | no |
| Open the profile of WoollyFox0042 as woollyfox0042 | boundary | yes | FR-006 |  | test:player-profile/fr-006-case | | no |
| Open a profile during a block of one hour and after its end | boundary | yes | FR-007 |  | test:player-profile/fr-007-block | | no |
| Settle a session with score 0 | boundary | yes | FR-008 |  | test:player-profile/fr-008-zero | | no |
| Show the statistics of a retired game | boundary | yes | FR-008 |  | test:player-profile/fr-008-retired | | no |
| Report the same settlement three times | retry | yes | FR-009 |  | test:player-profile/fr-009-twice | | no |
| Settle a session while the statistics are rebuilt | concurrency | yes | FR-010 |  | test:player-profile/fr-010-concurrent | | no |
| Finish a 51st tournament | boundary | yes | FR-011 |  | test:player-profile/fr-011-limit | | no |
| Enter a tournament without a valid attempt | boundary | yes | FR-011 |  | test:player-profile/fr-011-unranked | | no |
| Finish a tournament at 00:00 UTC on 27 December | boundary | yes | FR-011 |  | test:player-profile/fr-011-midnight | | no |
| Load a profile whose avatar picture is missing | boundary | yes | FR-015 |  | test:player-profile/fr-015-picture | | no |
| Report a settlement after the account was deleted | retry | yes | FR-016 |  | test:player-profile/fr-016-late | | no |
