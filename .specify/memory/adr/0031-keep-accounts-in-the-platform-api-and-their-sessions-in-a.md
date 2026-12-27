# ADR-0031 — Keep accounts in the Platform API and their sessions in a host-only cookie

**Status** Proposed

**Date** 2026-12-27

**Scope** apps/api, apps/web

**Supersedes** None

## Context

Players sign in with an email address and a password. The account, its nickname and its starting balance must be created together. Pages are rendered on the server for a signed-in player. Games run on subdomains of the same site, so a cookie for the whole domain would be sent to their origins, and they are allowed to send requests to the API.

## Decision

- Accounts, credentials and sign-in sessions are a module of the Platform API. Passwords are hashed with Argon2id from `node:crypto`, and tokens are random and stored as hashes.
- The web application sets the cookie `__Host-knit_session` for its own host only, with `HttpOnly`, `Secure` and `SameSite=Lax`.
- The browser sends its requests to `/api` of the web application. That passes them on to the Platform API with the token in a header, without a rule of its own.
- Every request that changes something needs the exact origin of the platform.

## Alternatives

- **Better Auth**: 1.7 supports Kysely and offers more than is needed. Its creation of an account does not take part in our transaction, so a starting balance could be missing, and its tables would be a second style beside ours.
- **A cookie for `.knit-arcade.win`**: no gateway, but the cookie reaches the origins of the games.
- **Tokens in the storage of the browser**: readable by every script of the page, and unknown while the server renders.
- **Signed tokens without a store**: cannot be revoked at once after a block or a change of the password.

## Consequences

- Web application and Platform API share a credential, so that the API can trust the network address of a visitor and answers these requests to
  nobody else.
- We maintain a small part that is critical for security ourselves. It has no second factor and no other providers. If one of these is asked for, look at this again.
- The web application carries all requests of browsers. The load test includes this path.
- `api.knit-arcade.win` stays for its health, and accepts no cookie.

## Related requirements

This record supports `req:player-identity/fr-006`, `req:player-identity/fr-007`, `req:player-identity/fr-008`,
`req:player-identity/fr-009` and `req:player-identity/fr-019`. They are in the specification
[player-identity](../../../specs/003-player-identity/spec.md).

## References

- [Stack: backend](../stack.md#backend)
- [Node.js: crypto.argon2](https://nodejs.org/api/crypto.html)
