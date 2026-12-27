# Quickstart: Player Identity

## Start

```sh
pnpm install
cp .env.example .env     # new: GATEWAY_KEY, API_INTERNAL_URL, SMTP_URL, MAIL_FROM, with values for local use
pnpm tickets:keys        # its first two lines belong into .env, and GAME_SERVER_CREDENTIAL needs 32 random characters
pnpm infra:up            # PostgreSQL, Valkey and Mailpit
pnpm db:migrate
pnpm dev
```

## Check by hand

| Step | Expected |
|---|---|
| Register on <http://localhost:3000/register> with `Purl@example.com` and `seven sleepy sheep` | The lobby, with a nickname such as `WoollyOtter4821` and 1000 beads |
| Open <http://localhost:8025> | Mailpit has one message with a link to `/confirm-email` |
| Open the link, wait, and look at `/account` in another tab | The address is still not confirmed |
| Press the button, then open the link again and press it again | First "confirmed" and 500 beads more, then "already confirmed" and the same balance |
| Sign in with a wrong password 5 times, then with the right one | 5 times the same answer, then the time to wait |
| Open `/account` in two tabs and sign out in one | Both tabs are those of a guest at once |
| Request a reset for `nobody@example.com` and for `purl@example.com` | The same page twice, and one message in Mailpit |
| Set a new password through the link | Every browser is signed out, and only the new password works |
| `docker compose stop mailpit`, register another player, `docker compose start mailpit` | The registration works at once, and the message arrives within a minute |
| `docker compose stop valkey`, then reload and sign in | The player is still signed in, and a sign-in works |
| Export on `/account` | A JSON file without a password, token or link |
| Delete the account | The start page as a guest. `purl@example.com` can register again |

## Check the gateway

```sh
curl -i -X POST http://localhost:3000/api/v1/auth/sign-out -H 'origin: http://localhost:4100'   # 403 forbidden
curl -i http://localhost:3000/api/internal/v1/admin                                              # 404 not_found
curl -i http://localhost:3001/v1/account                                                         # 404 not_found, the key is missing
```

## Check automatically

```sh
pnpm test:unit && pnpm test:integration && pnpm test:e2e
pnpm spec:trace    # exit 0
```

## Before production

The owner chooses the mail provider and sets it up as in [the runbook](../../docs/infrastructure/security.md#emails-to-players). Then a message to three large providers has to arrive in the inbox.
