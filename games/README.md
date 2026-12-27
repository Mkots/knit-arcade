# Games

There are no games yet. Each one gets a directory here when its feature is implemented.

| Game | Directory | Technology | Feature |
|---|---|---|---|
| Meteor Rush, an arcade game about surviving a meteor shower | `games/meteor-rush` | Phaser | 018-meteor-rush |
| Memory Grid, a memory puzzle | `games/memory-grid` | TypeScript and the DOM | 019-memory-grid |
| Dungeon Run, a small roguelike | `games/dungeon-run` | PixiJS | 020-dungeon-run |

Their assets will be original.

All three are [designed](../docs/design/README.md) and not built. The design adds a server part to each game, `games/<id>/server`, with its rules, and a demo mode without the
platform. The rules below describe what works today, and change with [ADR-0026](../.specify/memory/adr/0026-run-game-rules-in-one-separate-game-server-with-a-worker-for.md)
if the owner accepts it.

## Rules

A game is a static application on its own origin. It depends on `@knit-arcade/game-sdk` and its own engine, and on nothing else of this
repository. The platform never imports it. [ADR-0014](../.specify/memory/adr/0014-build-and-deploy-each-game-independently.md) has the
reasons, and `pnpm analyze` enforces it.

## Add a game

1. Write its specification with `/specknit-specify`. See [CONTRIBUTING.md](../CONTRIBUTING.md).
2. Create `games/<id>` with a `package.json` and a Vite configuration. [`apps/game-sandbox`](../apps/game-sandbox) is the smallest
   example. Choose a free port.
3. Connect it:

   ```ts
   import { connectToHost } from "@knit-arcade/game-sdk";

   const connection = await connectToHost({
     trustedHostOrigins: ["https://arcade.example"],
     capabilities: ["diagnostics"],
   });
   connection.onSessionEnded(() => stopTheGame());
   ```

4. Add its zone to [`fallow.toml`](../fallow.toml), and to the rules in [`tools/fallow-rules.jsonc`](../tools/fallow-rules.jsonc). The three
   planned games are there already.
5. If it has tests, give their configuration a `sourceId` and add that to [`specknit.toml`](../specknit.toml).
6. Register it: add its [manifest](../specs/001-engineering-foundation/contracts/game-manifest.md) to
   [`infrastructure/games/local.json`](../infrastructure/games/local.json) and its origin to `TRUSTED_GAME_ORIGINS`. Only a changed
   `TRUSTED_GAME_ORIGINS` needs a restart of the web application.
7. Open `/play/<id>`.
8. Bring it to [production](../docs/infrastructure/deployment.md#add-a-game).
