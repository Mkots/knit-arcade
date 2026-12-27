# Quickstart: Game storage

How to check the feature end to end. Step 1 by hand needs paid sessions (007) and a game that saves (020).

## Prepare

```sh
pnpm install
pnpm infra:up
pnpm db:migrate
```

## Automated checks

| Command | Expected |
|---|---|
| `pnpm test:unit` | Rules of a document and the rate limit pass |
| `pnpm test:contract` | A game in a frame loads and saves its own document |
| `pnpm test:integration` | Saves, conflicts, deletion, export and privacy pass against a real PostgreSQL |
| `pnpm test:e2e` | The list of saved games works on `desktop` and `phone` |
| `pnpm --filter @knit-arcade/database db:codegen:check` | The generated types fit the schema |

## By hand

1. Run `pnpm dev`, sign in, and open the sandbox game with a stake.
2. Load: revision 0 and no document. Save: revision 1.
3. Open the game in a second browser with the same account, load, and save: revision 2. Save in the first browser: a conflict with revision 2, and nothing is lost.
4. Open the account page. The list shows the game with size and time. Delete the document and confirm. Save in the first browser again: a conflict, and the list stays empty.
5. Export the account. The file contains each saved document.
6. Compare balance, XP, quests and achievements before and after steps 2 to 4. They are equal, except for the paid session itself.
