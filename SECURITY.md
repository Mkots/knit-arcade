# Security

## Report a vulnerability

Please use [private vulnerability reporting](https://github.com/Mkots/knit-arcade/security/advisories/new) and not a public issue. Describe
the steps and what an attacker gains. If the form is not available, open an issue that only asks for a private contact.

This is a young project, and it promises no response time. Only the branch `main` gets fixes.

## What the design protects

| Subject | Rule | Decision |
|---|---|---|
| Games | Every game is treated as hostile. It runs in a sandboxed frame from another origin and gets no credentials | [ADR-0013](.specify/memory/adr/0013-treat-every-game-as-untrusted-by-the-platform.md) |
| Messages | Sender window, origin and shape are checked, and each message goes to one exact origin | [ADR-0008](.specify/memory/adr/0008-connect-games-through-a-versioned-postmessage-protocol.md) |
| Accounts | The proof of a sign-in stays in a cookie that no script can read. The web application passes requests on and refuses every foreign origin | [ADR-0031](.specify/memory/adr/0031-keep-accounts-in-the-platform-api-and-their-sessions-in-a.md) |
| Guessing | Sign-ins, registrations, emails and exports are limited, also while Valkey is down. Only a registration and a change of the address tell that an address is taken | [specification](specs/003-player-identity/spec.md) |
| Value | Only the server decides about balances and rewards | [ADR-0009](.specify/memory/adr/0009-settle-the-virtual-economy-on-the-server.md) |
| Errors | The API reveals no internal detail. The identifier of the request leads to the log | [contract](specs/001-engineering-foundation/contracts/http-api.md) |
| Dependencies | Exact versions, no install scripts, no releases younger than a day | [ADR-0001](.specify/memory/adr/0001-use-one-pnpm-and-turborepo-monorepo-with-narrow-source.md) |
| CI | Read-only permissions, actions pinned to commits, no secrets | [workflow](.github/workflows/ci.yml) |
| Production | Private stores, one credential for each purpose, images without root rights | [runbook](docs/infrastructure/security.md) |
| Reports of errors | Built from a list of what may leave, without data of players | [ADR-0022](.specify/memory/adr/0022-track-errors-with-rustrak.md) |

Not there yet, because the features do not exist: a way for administrators to block an account, and a content security policy for the pages
beyond the ban on embedding them.

## Secrets

Settings with secrets live in `.env`, which Git ignores. `.env.example` only has credentials of the local containers. Betterleaks scans each
commit, and CI scans the files and the whole history.

Credentials of production are created on the server and never leave it, see [the runbook](docs/infrastructure/security.md).

If a scan finds a real secret, revoke it first. Removing it from a commit does not make it secret again. If the finding is wrong, make the
filter in `.betterleaks.toml` more exact, for that one value. Do not exclude files. The only file left out is `.env` on
your disk. It is still found in a commit.
