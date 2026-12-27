# Quickstart: Content Management and Administration

> Seasons, level tracks, achievements, quests, calendars and tournaments need their features. Everything else works on the computer of a developer.

## Start

1. `pnpm infra:up` and `pnpm db:migrate` start the services and create both schemas.
2. `pnpm --filter @knit-arcade/cms administrator:create` asks for name and email address, and prints a link for the password. A second run refuses, because an administrator exists.
3. `pnpm dev` starts everything. Open `http://localhost:3003/admin`, set the password with the link, and sign in.

## Check by hand

| Step | Expected |
|---|---|
| Open "Items" and take over the definitions in force | The starter set and the items for levels appear, each with version 1 and the state accepted |
| Create a season with an unknown field through a direct request to the CMS | Refused, and nothing is sent |
| Publish a banner without an English title | The document names the field, and the lobby is unchanged |
| Publish it with a title | "Accepted" within 5 seconds. The lobby of a player shows it at the next load |
| Stop the Platform API and publish again | "Sending". After the start of the API it becomes "accepted" without a click |
| Schedule a withdrawal in 2 minutes | The banner is gone within 3 minutes |
| Create an administrator with the role Editor, sign in as them and open a player | No access, and the direct request answers 403 |
| Adjust the balance of a player by 500 beads and click twice | One transaction. Both tabs of the audit are filtered by the player: one entry |
| Switch the shop off and buy an item as a player | Refused, and the balance is unchanged |
| Stop the CMS and use the arcade | No difference |

## Tests

| Command | Expected |
|---|---|
| `pnpm test:unit` and `pnpm test:contract` | Pass without Docker |
| `pnpm test:integration` | Passes, with the CMS and the API against real services |
| `pnpm test:infrastructure` | Passes, with the stack `cms` |
| `pnpm test:e2e` | Passes in both projects. The specs of the CMS run in `desktop` only |
| `pnpm exec specknit gate` | Exit 0 |
