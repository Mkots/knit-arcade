# Games

Memory Grid can be played. The other two get their directories when their features are implemented.

| Game | Directory | Technology | Feature |
|---|---|---|---|
| Meteor Rush, an arcade game about surviving a meteor shower | `games/meteor-rush` | Phaser | 018-meteor-rush |
| Memory Grid, a memory puzzle | `games/memory-grid` | TypeScript and the DOM | 019-memory-grid |
| Dungeon Run, a small roguelike | `games/dungeon-run` | PixiJS | 020-dungeon-run |

Their assets will be original.

Meteor Rush and Dungeon Run are [designed](../docs/design/README.md) and not built. Every game has a server part, `games/<id>/server`, with its rules, and a demo mode
without the platform.

`pnpm --filter @knit-arcade/memory-grid demo` plays Memory Grid alone. In the platform it is at `/play/memory-grid`, and needs the Game Server.

## Rules

A game has two parts. Its client is a static application on its own origin. It depends on `@knit-arcade/game-sdk`, its own engine and the messages of
its rules, and on nothing else of this repository. Its rules are a module in `games/<id>/server` that runs on the Game Server and decides the result.
Only the Game Server imports it, and the platform imports neither part. [ADR-0014](../.specify/memory/adr/0014-build-and-deploy-each-game-independently.md) has the
reasons, and `pnpm analyze` enforces it.

## What a game can use

The connection offers a group of functions for each capability that the manifest declares, the game asks for and the platform grants. A group that was
not granted is `undefined`, so a game has to work without it.

| Capability | Group | Use |
|---|---|---|
| `play` | `connection.play` | `ready(version)` when everything is loaded, `command(intent)`, `exit()`, and `on(event, listener)` for the view, pauses, offers and the end |
| `purchases` | `connection.purchases` | `request(kind)` asks the visitor for a continue or an extra attempt, outside of the game |
| `storage` | `connection.storage` | `load()` and `save(request)` for one document of the game. Another device may have saved first |
| `progress` | `connection.progress` | `list()` and `onUpdated(listener)` for the quests and achievements of this game |
| `preferences` | `connection.preferences` | `onChanged(listener)` for theme, language, sound and reduced motion |
| `diagnostics` | `connection.ping()` | A sign of life |

- The stake is charged when the game says `ready`, not before. Say it only when the visitor can play.
- A game sends intents and draws views. It never sends a result, and it never gets a price, a balance or an identity.
- After `paused`, wait for `resumed` before sending the next command.
- Ask for a purchase only after an action of the visitor, and never repeat the request alone.

The [methods](../specs/006-game-integration/contracts/game-protocol-methods.md) have every field, limit and error.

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

4. Write its rules as a [module](../specs/022-game-server/contracts/game-module.md) in `games/<id>/server`, with `./messages` as an export of its own for the
   client. `describeGameModule` of `@knit-arcade/game-module/testing` tests what every module has to keep. The [counter game](../tests/counter-game) is
   the smallest example. Add one line to the [registry](../apps/game-server/src/registry.ts).
5. Give the package of the client the script `"demo": "node ../../apps/game-demo/src/main.ts <id>"`. Then `pnpm --filter @knit-arcade/<id> demo` starts
   the game alone at `http://127.0.0.1:4110`, without the platform and without a container.
6. Add its zone to [`fallow.toml`](../fallow.toml), and to the rules in [`tools/fallow-rules.jsonc`](../tools/fallow-rules.jsonc). The three
   planned games are there already.
7. If it has tests, give their configuration a `sourceId` and add that to [`specknit.toml`](../specknit.toml).
8. Register it: add its [manifest](../specs/001-engineering-foundation/contracts/game-manifest.md) to
   [`infrastructure/games/local.json`](../infrastructure/games/local.json) and its origin to `TRUSTED_GAME_ORIGINS`. Only a changed
   `TRUSTED_GAME_ORIGINS` needs a restart of the web application.
9. Open `/play/<id>`.
10. Bring it into the catalog, so that visitors find it: an administrator writes its definition in the CMS and publishes it there. Its address has to be on an origin in
    `TRUSTED_GAME_ORIGINS` of the API and of the web application. On your machine, `pnpm --filter @knit-arcade/api definitions:apply <file>` publishes the definitions of a file such
    as [`definitions.local.json`](../infrastructure/games/definitions.local.json). From then on the catalog decides about the game, and its entry in the file has no effect.
11. Bring it to [production](../docs/infrastructure/deployment.md#add-a-game).
