# Quickstart: Engineering Foundation

Needs Docker and [mise](https://mise.jdx.dev). Without mise, install the versions of Node.js and pnpm from
[`mise.toml`](../../mise.toml).

## Start

```sh
mise install
pnpm install
cp .env.example .env
pnpm infra:up
pnpm db:migrate
pnpm dev
```

| Address | Expected |
|---|---|
| <http://localhost:3000> | The start page. It says that the platform is ready |
| <http://localhost:3000/play/sandbox> | The sandbox in a frame from port 4100. Its state becomes "Connected" |
| <http://localhost:3001/health/ready> | `"status": "ready"` |

`pnpm ladle` opens the component catalog on port 61000.

## Check

```sh
pnpm check    # types, lint, format, architecture, secrets, specification, unit, contract and tooling tests
pnpm verify   # everything, with real services and browsers, and the Specknit gate
```

`pnpm verify` ends with `PASS`.

## Try the failure cases

- `docker compose stop postgres`: the readiness answers 503 and names the database, and the start page says that the platform is
  unavailable.
- Change `DATABASE_URL` in `.env` to `nonsense` and start again: the API stops and names the setting.
- Add a manifest to `infrastructure/games/local.json` while everything runs: `/play/<id>` finds the game.
