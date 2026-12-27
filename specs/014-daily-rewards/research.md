# Research: Daily Rewards

Decided on 2026-12-27. No library is chosen by this feature, so no documentation of one was checked. The behaviour of row locks and constraints of PostgreSQL is
assumed as documented, and the integration tests will show it.

| Question | Decision | Why | Alternatives |
|---|---|---|---|
| How is the queue of boosters kept in order? | The lock of the account orders all grants of a player. The start is then the larger one of now and the last end | All callers need the state of the account anyway, and one lock is enough | A state row for each kind: a second truth. An exclusion constraint over intervals: needs the extension `btree_gist`, and only refuses instead of appending |
| When is the clock read? | After the account is locked | A request that waited over midnight is judged by the instant of the check, and a booster never starts before a charge that was committed earlier | At the arrival of the request: a claim could be granted for a day that ended during the wait |
| Who ends a booster? | Nobody. Its interval answers for each instant, also for past ones | No job can be late or fail | A job that sets a state: wrong between two runs |
| How is a day granted once? | Primary key of account and day, and the key of the bundle | Claim and buy-back share both, so they exclude each other | A check in the code only: fails with two tabs |
| What is stored for a missed day? | Nothing. It follows from month, registration and records | No job at midnight for every player | A row for each player and day |
| Where are the amounts? | Pure functions in the code | The economy is no definition, and the simulation calls the same functions | A table: could be edited without a review |
| Does a buy-back send the price that was shown? | No | The price of a day is constant for a release. The shop needs this check, because an administrator can change the rarity of an item there | `price_changed` as in the shop: another error for a case that a release makes possible for seconds |
| Is the calendar cached? | No. One read of at most 31 rows by primary key, and one theme | Always right after a claim, and nothing to lose with Valkey | Valkey: saves a query of a few milliseconds |
| Does a refusal belong to the key? | No, only a success | A refusal changed nothing, and with enough stitches the same intent should succeed | Storing refusals: an extra table |
| How do tests in the browser see a missed day on the 1st of a month? | The answer of the API is replaced in the browser, after a navigation inside of the page | No clock setting in the production program | A setting for the clock: a risk in production |

**Assumptions.** The amounts were only checked by hand. The simulation of 028 shows whether buying back and boosters keep the economy stable.
