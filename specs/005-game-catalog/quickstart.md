# Quickstart: Game Catalog

> The import of a game from a file (FR-020) is not built yet. Everything else works.

## Prepare

```sh
pnpm install
pnpm infra:up && pnpm db:migrate
pnpm --filter @knit-arcade/api definitions:apply ../../infrastructure/games/definitions.local.json
pnpm dev
```

Expected: the command prints one line for each definition with `accepted`. A second run prints the same and changes nothing.

## Look

| Step | Expected |
|---|---|
| Open `http://localhost:3000/games` | The published game of the file, with the filter for its category |
| Open the game, choose the demo | `/play/{gameId}` opens the frame. Nothing is charged |
| Set `state` to `hidden` and raise `version` in the file, apply it, wait 90 seconds | The catalog says that there are no games. The page says that the game is not available |
| Apply the first version again | `refused`, `version_outdated` |
| Use an unknown category and an origin that is not trusted | `refused` with `unknown_reference` and `origin_not_trusted` |
| Stop the API and load `/games` again | The last copy, and a message that playing with a stake is not possible |
| Open `http://localhost:3000/play/sandbox` | The sandbox connects, although `/games` does not have it |

## Import a game from a file

```sh
pnpm --filter @knit-arcade/api games:import ../../infrastructure/games/local.json sandbox
```

Expected: `imported`, and `unchanged` when repeated. The game is hidden, and `/play/sandbox` still works.

## Tests

```sh
pnpm test:unit && pnpm test:integration && pnpm test:e2e
pnpm exec specknit lint
pnpm exec specknit trace --feature game-catalog
```

Expected: exit code 0 for each.
