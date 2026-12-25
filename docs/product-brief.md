# Product Brief

Knit Arcade is a browser gaming platform with a warm, hand-knitted look. Players will move between small original games and keep
one profile, one wallet of virtual currency and one history of progress.

It is also the public reference implementation of [Specknit](https://github.com/Mkots/specknit): a real product whose requirements,
decisions, code and evidence can be followed from one to the next. The application itself is only about games. It never advertises
or demonstrates Specknit.

## For whom

| Audience | What they need |
|---|---|
| Players | Games that start quickly in a browser, and progress that counts everywhere |
| Game developers | A stable way to connect a game without knowing the platform's code |
| Readers of the repository | A believable example of development from specifications, with its limits stated |

## What the platform will offer

- An identity and a profile, and a catalog of games.
- A wallet with virtual currency, loyalty points that games grant through the platform, and an exchange between both.
- Progression, achievements, daily quests and rewards, a shop and leaderboards.
- Storage for each game, kept apart from other games.

The planned games are in [games/](../games/README.md). The order of the work is in the [roadmap](roadmap.md).

## Principles

- **The server decides about value.** A game reports what happened, never what it is worth.
- **Games are guests.** Each one runs on its own origin and is built and released alone.
- **Nothing is lost by accident.** Whatever belongs to a player survives the loss of every cache.
- **Everybody can play.** Pages work with a keyboard, on a small phone and with assistive technology.

## Never in scope

Real money, deposits, withdrawals, cash equivalents, payment integrations, and games or assets that are not original.

## Today

Only the foundation exists: a start page, a health check, the connection to a sandbox in a frame, and the tools around them. There
is no game, no account and no currency yet.
