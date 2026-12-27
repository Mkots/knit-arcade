# Contract: Reward Functions

How modules of the Platform API grant bundles and ask for boosters. In-process, version 1.

| | |
|---|---|
| **Owner and receiver** | 014 daily rewards, `apps/api/src/modules/daily-rewards` |
| **Senders of `grantBundle`** | 011 progression, 012 achievements, 013 daily quests, and the calendar itself |
| **Senders of `effectiveBooster`** | 009 loyalty, 011 progression |
| **Rights** | Only modules of the same process. No route leads here directly |
| **Time limit** | That of the transaction of the caller. Nothing waits for the network |

## `grantBundle(tx, { accountId, source, sourceKey, bundle, occurredAt })`

| Field | Rule |
|---|---|
| `source` | `calendar`, `quest`, `achievement` or `level` |
| `sourceKey` | 1 to 120 characters, unique for the cause within the account and the source, such as `level:2027-01:5` |
| `bundle.beads` | Integer from 0. Above 0 only for `level` |
| `bundle.stitches` | Integer from 0 |
| `bundle.boosters` | List of `xp` and `loyalty`, may be empty |
| `bundle.items` | List of item identifiers, may be empty. Not empty only for `level` |
| `occurredAt` | Instant of the cause. It is recorded and does not decide when a booster starts |

At least one part is not empty. XP is no part of a bundle: a caller gives it with `awardXp`.

**Locks.** The function locks the account, whatever its state, and then the wallet. It holds both before it calls `grantItem` of 015, which demands that. Locking an account that the transaction holds already costs nothing. A caller
that takes the wallet or any later lock before MUST have locked the account first with `lockAccount`. This also holds for consumers of events.

**Answer**

| `status` | Meaning |
|---|---|
| `granted` | With `repeated` (true if the key existed), `beads`, `stitches`, `boosters` with `kind`, `startsAt` and `endsAt`, and `items` with `itemId`, `outcome` and `stitches` |
| `nothing_granted` | The account is deleted (`closed`). The caller records its cause as done |

### Errors

Each one is a defect of the caller. The function throws, and the whole transaction of the caller is rolled back.

| Error | When |
|---|---|
| Content not allowed | The source may not grant this part, an amount is negative or no integer, or the bundle is empty |
| Key with other content | The key exists for this account and source with another amount, booster or item |
| Unknown item | The shop never accepted the item. See 015 shop |

**Retries.** The caller repeats its whole operation with the same key. A repetition returns the first answer with `repeated: true`.

**Successful example.** Level 5 is reached at 10:00, and an XP booster of the player runs until 18:00:

```json
{ "accountId": "0198f3c1-0000-7000-8000-000000000001", "source": "level", "sourceKey": "level:2027-01:5",
  "bundle": { "beads": 50, "stitches": 0, "boosters": ["xp"], "items": ["0198f3c1-0000-7000-8000-0000000000a1"] }, "occurredAt": "2027-01-10T10:00:00.000Z" }
```

```json
{ "status": "granted", "repeated": false, "beads": 50, "stitches": 0,
  "boosters": [{ "kind": "xp", "startsAt": "2027-01-10T18:00:00.000Z", "endsAt": "2027-01-11T18:00:00.000Z" }],
  "items": [{ "itemId": "0198f3c1-0000-7000-8000-0000000000a1", "outcome": "granted", "stitches": 0 }] }
```

**Failing example.** The same call with `"source": "quest"` throws "content not allowed", because a quest grants neither beads nor items. Nothing is stored.

## `effectiveBooster(tx, accountId, kind, instant)`

Answers `1500` if a booster of the kind has `startsAt <= instant < endsAt`, and `1000` otherwise, also for an account that does not exist. `instant` may be in the
past, normally the charge of a session. It takes no lock and never fails for a valid instant.

**The answer is final** when the caller holds the lock of the account and `instant` is not after the current time: a later grant only starts later.

Example: with a booster from 12:00 until 12:00 of the next day, the answer is 1500 at 12:00:00.000, 1500 at 11:59:59.999 of the next day, and 1000 at 12:00:00.000 of
the next day.

## Pure rules

`rewardOfDay(day)`, `priceOfDay(day)`, `nextBooster(lastEnd, now)` and `BOOSTER_PERMILLE` are exported for the simulation of 028 platform quality. They read nothing.
