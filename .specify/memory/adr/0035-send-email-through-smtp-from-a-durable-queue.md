# ADR-0035 — Send email through SMTP from a durable queue

**Status** Accepted

**Date** 2026-12-27

**Scope** apps/api

**Supersedes** None

## Context

Confirming an address, recovering a password and changing an address need email. The platform sends none today, and has no provider. A slow or failing provider must not stop a registration.

## Decision

- A message is a row that is written in the transaction of its cause. A loop in the Platform API sends it and repeats failures with growing pauses, for as long as its link is valid.
- It is sent over SMTP with `nodemailer`. The provider is a setting, so it can change without code.
- A link carries a random token, and only its hash is stored in the account. The message itself is deleted after it was sent.
- Development and tests use Mailpit in a container.
- **The owner chooses the provider, and sets the records SPF, DKIM and DMARC, before the feature goes to production.**

## Alternatives

- **The API of one provider**: more reports about delivery, and code for this provider.
- **An own mail server**: messages from a new address on a VPS are often refused.
- **Sending during the request**: a slow provider makes registration slow, and a failure loses the message.

## Consequences

- Without a provider, everything except email works. The interface says that a message may take some minutes.
- The queue holds an address for a short time, so it belongs to personal data. The link is created when the message is sent.

## Related requirements

This record supports `req:player-identity/fr-010`, `req:player-identity/fr-012`, `req:player-identity/fr-014` and
`req:player-identity/fr-015`. They are in the specification
[player-identity](../../../specs/003-player-identity/spec.md).

## References

- [Stack: backend](../stack.md#backend)
