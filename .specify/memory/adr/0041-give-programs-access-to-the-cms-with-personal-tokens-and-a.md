# ADR-0041 — Give programs access to the CMS with personal tokens and a command-line tool

**Status** Accepted

**Date** 2026-12-28

**Scope** CMS, releases

**Supersedes** None

## Context

Agents fill the CMS. The only way in was the sign-in of a person, which lasts 8 hours and lives in a browser. The plan of [content management](../../../specs/023-content-management/plan.md) had excluded API keys, because nobody
needed them and those of Payload are as powerful as their owner. The owner decided the direction, and the points marked with (owner), in [issue 66](https://github.com/Mkots/knit-arcade/issues/66).

## Decision

This changes one point of the plan of feature 023: programs may use the CMS without the sign-in of a person.

- **Personal access tokens** with a strategy of our own. A token has a name, fewer rights than its owner or as many, and at most 90 days (owner). Only its hash is stored.
- **Only content** (owner): a token reaches documents, publications and pictures. The list of addresses is closed, so everything new is refused at first.
- **A command-line tool**, `knit-cms`, in TypeScript with Commander (owner). It has no rules of its own.
- **One executable file** for macOS and Linux, attached to the release of Knit Arcade with its version (owner). It is a [single executable application](https://nodejs.org/api/single-executable-applications.html) of Node.js, built by tsdown on a runner of its platform.
- Programs speak the documents of `packages/contracts`, and not the rows of Payload.

## Alternatives

| Option | Why not |
|---|---|
| An MCP server | It only helps agents. A tool also helps people and CI. It can be added later with the same tokens |
| The API keys of Payload | One for each account, without expiry, with all rights of the account and everything in reach |
| Longer sessions | A cookie of a person in a program, with all rights |
| A package in npm | It needs Node.js and a second release |
| Go or Rust | A smaller file, but a second language, and the schemas twice |
| Bun | A second runtime |

## Consequences

- A file has about 150 MB, 50 MB as a download, because it contains Node.js.
- Single executables are in active development in Node.js, and experimental in tsdown. The build is one step of a few lines, and every file is started before it is attached.
- Releases need a runner with macOS, because only there the file gets its signature. It is not notarized by Apple, so a file from a browser has to be allowed once. One from `curl` or `gh` works.
- Linux needs glibc and `libatomic1`. Alpine is not supported.
- A leaked token can change content until it is revoked or expires, and nothing else.

## Related requirements

[Command line for the CMS](../../../specs/029-cms-cli/spec.md), all requirements.

## References

- [Issue 66](https://github.com/Mkots/knit-arcade/issues/66)
- [Trial and comparison](../../../specs/029-cms-cli/research.md)
- [ADR-0029](0029-manage-content-and-operations-with-payload-cms-4-in-its-own.md)
