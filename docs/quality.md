# Quality

Which checks exist, when they run, what a release needs, and what to do when one fails. The requirements are in
[028-platform-quality](../specs/028-platform-quality/spec.md), and the commands of every day in [CONTRIBUTING.md](../CONTRIBUTING.md).

## Layers

Every check belongs to one layer. The table in [FR-001](../specs/028-platform-quality/spec.md#fr-001-layers-and-their-moments) says when each one runs.

| Layer | Question | Command | Where |
|---|---|---|---|
| Unit | Does one rule calculate correctly? | `pnpm test:unit` | Next to the code |
| Property | Does a rule hold for all inputs? | `pnpm quality:properties` | In the unit and the integration tests |
| Contract | Do both sides of an interface agree? | `pnpm test:contract` | Next to the code |
| Integration | Does it work with the real stores, also at the same time? | `pnpm test:integration` | `tests/integration` |
| End to end | Can a visitor do it on a desktop and on a phone? | `pnpm test:e2e` | `tests/e2e` |
| Script size | Do scripts stay in their budget? | `pnpm quality:scripts`, after `pnpm build` | `tests/pages` |
| Page laboratory | Do pages stay in their budget? | `pnpm quality:pages`, after `pnpm build` | `tests/pages` |
| Simulation | Does the economy stay in balance? | `pnpm quality:simulation` | `tests/simulation` |
| Load | Do 100 players fit? | `pnpm quality:load`, see [its environment](../specs/028-platform-quality/quickstart.md) | `tests/load` |

`pnpm test:quality` checks the tools themselves with small runs, also at night. The full load test needs a computer like the one of production, so somebody starts it before a release. A small run is never evidence for speed, capacity or balance.

Every pull request runs [`ci.yml`](../.github/workflows/ci.yml). At 02:17 UTC, and whenever somebody starts it under Actions, [`nightly.yml`](../.github/workflows/nightly.yml) runs the
long ones. Five computers share the properties, because one would need more than six hours. GitHub shows a failed night, and nothing else sends an alarm.

## Rules of value

Two suites in `tests/integration` watch everything that moves beads, stitches, XP or items.

- [`economy.property.test.ts`](../tests/integration/src/properties/economy.property.test.ts) plays generated sequences with the real stores, and after each
  operation every rule in [`invariants.ts`](../tests/integration/src/properties/invariants.ts) has to hold.
- [`concurrency.test.ts`](../tests/integration/src/concurrency.test.ts) sends each operation of a player 20 times at the same moment.

A feature that moves value adds three things:

1. Its operation in [`operations.ts`](../tests/integration/src/properties/operations.ts), and its module in `arcade.ts` next to it.
2. One invariant for each rule in `invariants.ts`. It compares what the feature stored with the ledger, and does not repeat the code of the feature.
3. A line in [`simultaneously.ts`](../tests/integration/src/simultaneously.ts) if a player asks for it with an operation key. The test fails for a route without one.

## Repeat a failed property

The message has the seed, the instant and the shortest sequence that was found:

```sh
PROPERTY_SEED=<seed> PROPERTY_PATH=<path> pnpm --filter @knit-arcade/integration-tests test:integration
```

The report of such a run is no evidence, so run the suite again without the variables. The seed of a real defect becomes a normal example in the test of
its feature. Never narrow the generator to get rid of a finding.

`PROPERTY_CASES` changes the number of cases of every property. A value of several independent sequences counts for as many, see `sequences` of
`checkProperty`. If a test needs a longer time limit than usual, it takes `timeLimit(…)`, which gives a run with many cases the time that it needs.

## Evidence before a release

A release needs a passed result of every layer for its commit:

```sh
gh run download --name quality --dir reports/quality <run of Nightly>
pnpm quality:evidence --commit <commit>
```

`gh run list --workflow nightly.yml` lists the nights. The command prints a line for each layer, and exits with 0 only if all of them passed:

| State | Meaning | What to do |
|---|---|---|
| `passed` | A complete run for this commit, or for an earlier one after which nothing changed that it checked | |
| `failed` | A limit was broken, or the run never ended | Read its reason and repair it |
| `missing` | No complete run exists | Run it |
| `outdated` | A file changed that the run had checked. It is named | Start Nightly on this commit |

A run on files that are not committed never counts. A computer that is too slow for the page laboratory gives the verdict `invalid`, which says nothing about the pages.

## Correct the model

A broken limit of the simulation is a finding about the numbers of the [economy](design/economy.md), never a reason to change the limit in the same step.

1. Find the measure and the profile, and repeat the run with the printed seed.
2. Decide if the description of the players or a rule of the economy is wrong. Players are corrected with evidence, such as measured sessions after the launch.
3. Change one number at a time, first those that the report names for this measure.
4. Run the full simulation again with all seeds.
5. The owner decides. The change becomes a new revision of the requirement that owns the number, and the economy follows.
