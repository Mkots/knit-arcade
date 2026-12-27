# ADR-0039 — Demand evidence only for requirements that are implemented

**Status** Accepted

**Date** 2026-12-27

**Scope** Whole project

**Supersedes** None

## Context

The product is designed in one step and built feature by feature. Specknit 0.6 demands code and tests of every requirement in `specs/`, so a
design in `main` makes every pull request fail until the whole product exists.

## Decision

- A specification says in its head what is not implemented yet: the whole feature with its status, or single requirements in a list.
  [CONTRIBUTING.md](../../../CONTRIBUTING.md#take-a-designed-feature-into-implementation) has both forms.
- [`specification.ts`](../../../tests/tooling/src/specification.ts) runs `specknit trace` and `specknit gate`, and leaves out the findings that only
  say that a marked requirement has no code and no tests. Every other finding counts, also one that the program does not know.
- A mark that is wrong fails: on a requirement with code or a test, or with a name that does not exist. So a finished feature cannot be excused by
  marking it.
- `specknit lint` checks designs like everything else.

## Alternatives

- **Keep designs out of `main`.** They would be reviewed and corrected in a branch that gets old.
- **Hide them from Specknit with `.ignore`.** Links from decision records to them break, and the gate still reads their scenarios.
- **Remove `Needs:` from designs.** The names of the planned tests would be lost, and scenarios could not refer to them.
- **The record of gaps of Specknit, `adoption`.** It is about files without a requirement, and excuses no missing link.

## Consequences

`specknit trace` and `specknit gate` without the program, and their HTML reports, still list what is not implemented. The program depends on the
JSON reports of Specknit, so an upgrade has to pass its tests. It can go when Specknit knows designed requirements itself.

## Related requirements

This record supports `req:engineering-foundation/fr-027` in the
[foundation specification](../../../specs/001-engineering-foundation/spec.md).

## References

- [ADR-0012](0012-develop-from-specifications-with-specknit.md)
