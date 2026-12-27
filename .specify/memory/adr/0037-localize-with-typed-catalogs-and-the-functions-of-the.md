# ADR-0037 — Localize with typed catalogs and the functions of the platform

**Status** Accepted

**Date** 2026-12-27

**Scope** apps/web, packages/ui, games/*

**Supersedes** None

## Context

The product starts in English only. The owner wants interface, content, games and messages to be ready for more languages, with a fallback and formats for dates and numbers.

## Decision

- Texts of the interface are in catalogs: one TypeScript file for each area and language. A text with values is a function. The English catalog is the type, so a wrong key or a missing value does not compile.
- Another language may be incomplete. A missing text falls back to English.
- Numbers, dates, durations and plural forms come from `Intl`.
- Content of the CMS has a field for each language, with the same fallback.
- The Platform API sends codes and values, never sentences. Emails use a catalog of their own in the API.
- A game gets the language through the protocol, and has its own small catalog.
- English has no prefix in the address. Another language will get one, such as `/de/`.

## Alternatives

- **Paraglide or i18next**: made for many languages and translators. Today there is one language, and the constitution asks for dependencies that serve something that exists.
- **Texts in the components**: free today, and expensive with the second language.

## Consequences

- Translators would have to edit TypeScript files. When a second language is decided, compare this with a library again. The catalogs can be converted by a script.

## Related requirements

This record supports `req:app-shell/fr-018` and `req:app-shell/fr-019`. They are in the specification
[app-shell](../../../specs/025-app-shell/spec.md).

## References

- [Stack: web](../stack.md#web)
