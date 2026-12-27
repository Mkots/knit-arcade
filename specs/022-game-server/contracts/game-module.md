# Contract: Game Module

| | |
|---|---|
| **Sender, receiver** | Game Server → module of a game, in a worker for each game. A worker is a child process of the Game Server |
| **Version** | 1, as the constant `GAME_MODULE_CONTRACT`. A module names the version that it implements |
| **Owner** | game-server (022). The rules belong to each game |
| **Rights** | The module gets the seed, commands and time. It uses no network, clock, randomness, files or settings of its own |
| **State** | Built in `packages/game-module`. Only the counter game of the tests implements it |

`packages/game-module` has these types, the random numbers and the shared tests. The server part of a game is a package of its own in `games/<id>/server`, for example
`@knit-arcade/meteor-rush-server`. Its export `.` has the module as default, and its export `./messages` the schemas of its command and its view and the version of the
module. The client of the game imports `./messages` and nothing else from there. The Game Server lists the modules in `apps/game-server/src/registry.ts`.

## Interface

```ts
interface GameModule<State, Command, View> {
  contract: 1
  gameId: string
  version: string // major.minor.patch
  tickRate?: number // steps in a second, integer from 1 to 20
  commandSchema: ZodType<Command>
  viewSchema: ZodType<View>

  create(input: { seed: string }): State
  onCommand(state: State, command: Command, time: GameTime): { state: State } | { rejected: string }
  tick?(state: State, time: GameTime): State
  status(state: State): Status
  view(state: State): View
  result(state: State): Result
  continue(state: State): State
}

type GameTime = { elapsedMs: number }
type Status = { kind: 'running' } | { kind: 'completed' } | { kind: 'defeated'; continueAllowed: boolean }
type Result = { score: number; performance: number; metrics: Record<string, number> }
```

`tickRate` and `tick` exist together or not at all.

## Rules for the module

- Every operation is a pure function. It never changes its arguments, never waits, and depends on nothing but them.
- `State` is plain data that `structuredClone` can copy, at most 256 KB as JSON. The state of the random numbers is part of it.
- Returning the same `state` object says that nothing changed. The server then sends no view.
- `view` has only what the player may know now. It has at most 32 KB as JSON. It may also have what happened last, such as an impossible move or the events of a turn.
- `score` is an integer from 0. `performance` is an integer from 0 to 1000, and follows from the state by the fixed formula of the game.
- `metrics` has at most 16 integers. Their names are in camelCase and never contain anything about a person.
- `result` works in every state, because a player can leave at any time. It does not name the outcome.
- After `completed` or `defeated`, only `view`, `result`, `status` and `continue` are called.

## Who calls what

| Operation | Called | Then |
|---|---|---|
| `create` | Once, after a paid start was confirmed or a demo was admitted | `view` for `welcome` |
| `onCommand` | For each command that passed `commandSchema`, in the order of `seq` | `status`, then `view` if the state changed. `rejected` has a code in snake_case, goes to the client, and changes nothing |
| `tick` | `tickRate` times in a second of game time | as above |
| `status` | After each change | `completed` ends the session. `defeated` leads to an offer or to the end |
| `continue` | At most once for each bought continue, only while `continueAllowed` is true | `status` must be `running` again |
| `result` | Once at the end | Report to the Platform API, `ended` to the player |

The outcome is `completed` or `defeated` by `status`. The Game Server decides `abandoned`.

## Defeat and continue

`continueAllowed: false` says that no continue makes sense, for example when the time of the game is over. The Game Server then ends the session at once. With `true`, it
offers a continue in a paid session, if the Platform API (007) confirms the offer. A demo ends at each defeat. The module never learns whether it is a demo or what
anything costs.

`continue` keeps the game time and everything that the game does not explicitly restore.

## Time

- `elapsedMs` is game time since `create` in whole milliseconds. It stands still while the session is paused and while a continue is offered.
- With `tickRate`, the length of a step is `1000 / tickRate` milliseconds. `tickRate` must divide 1000: 1, 2, 4, 5, 8, 10 or 20. In `tick`, `elapsedMs` is the number of this
  step times its length. In `onCommand`, it is that of the last step.
- Without `tickRate`, `onCommand` gets the game time that has passed. A game that ends by time needs a `tickRate`.
- Steps are never longer or shorter. If the server is late, it makes up for at most 5 steps at once and leaves out the rest. Game time is then slower than the clock and never faster.
- The first step comes one step length after the game began to run.

## Random numbers

`seed` is a string of 32 hexadecimal digits. The Game Server draws it for each session from a cryptographic source, and never logs or sends it. `packages/game-module`
offers `seedRandom(seed)`, which returns a plain state, and `nextInt(random, bound)`, which returns `{ value, random }` with a uniformly distributed integer from 0 to
`bound − 1`. A module must not use another source.

## Errors

| What happens | Effect |
|---|---|
| An operation throws, a result, status or view breaks the rules above, or the Platform API refuses the result | Only this session fails, with `module_crash` |
| The worker ends, or its data needs more than 64 MB | All sessions of this game fail with `module_crash`. The worker starts again |
| The worker does not answer for 2 seconds | The worker is ended. All sessions of this game fail with `module_unresponsive` |

There is no repetition: a failed paid session is refunded.

## Shared tests

`describeGameModule(module, { play, commands })` from `packages/game-module/testing` runs in the unit tests of each game. `play` is a program that plays to an end: it
gets the view and returns the next command, or `undefined` to let one step of time pass. `commands` is an arbitrary of `fast-check` that generates valid commands, whether they make sense or not. The tests check:

1. The same seed, commands and times give equal views and results, also after `structuredClone` of each state.
2. No operation changes its arguments, uses `Date`, `Math.random`, `performance`, timers or the network, or returns a promise.
3. Each view fits `viewSchema` and 32 KB, and does not contain the seed.
4. Each result has the right ranges, in every state that was reached.
5. An allowed continue leads to `running`, keeps the time, and does not lower the score.
6. Arbitrary JSON never throws in `commandSchema`, and a valid command never throws in `onCommand`.
7. The game ends by itself within 600 seconds of game time without a command, if it has a `tickRate`.

## Changes

| Change of a game | Version | Effect |
|---|---|---|
| Rules, balance or messages that an old client cannot use | Major | An old client gets `version_mismatch`. The catalog has to accept the new major version |
| New fields that an old client ignores | Minor | none |
| Correction without another behaviour for the player | Patch | none |

## Successful example

```ts
const { state } = module.onCommand(started, { kind: 'open', card: 3 }, { elapsedMs: 4000 })
module.status(state) // { kind: 'running' }
module.result(state) // { score: 0, performance: 0, metrics: { pairs: 0, mismatches: 0 } }
```

## Failing example

```ts
module.onCommand(started, { kind: 'open', card: 3 }, { elapsedMs: 4500 })
// { rejected: 'card_already_open' }: the state stays, and the client gets
// {"type":"rejected","seq":2,"reason":"card_already_open"}
```
