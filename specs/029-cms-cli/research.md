# Research: Command Line for the CMS

## Trial: one executable file (2026-12-28)

A tool with Commander, Zod, `fetch` and `FormData` was built with tsdown 0.23.12 and Node.js 26.15.1.

| Question | Result |
|---|---|
| Does it build? | Yes, in 3 seconds for each platform. tsdown can also build for another platform with `@tsdown/exe` |
| Size | 154 MB for Linux, 146 MB for macOS. 49 MB as `tar.gz` |
| Start | 0.06 seconds until `--version` is answered |
| Without Node.js | Works. Linux needs glibc and `libatomic.so.1`, which `debian:trixie-slim` does not have (package `libatomic1`) |
| Proxy and certificates | `--use-env-proxy` and `--use-system-ca` have to be built in with `execArgv`. Tested through the proxy of a cloud session |
| macOS | A file that was built on Linux is not signed, and Apple silicon refuses to start it. It has to be built or signed on macOS |

The job of the release ran as a trial on runners for macOS on Apple silicon, Linux x64 and Linux arm64 ([run](https://github.com/Mkots/knit-arcade/actions/runs/52388420439)). Each file started on its platform.

**Decision**: build each file on a runner of its own platform, start it there, and attach it afterwards.

## Tokens

- **The API keys of Payload 4.0.0-beta.15** store one key for each account, encrypted and not hashed, without expiry, without fewer permissions than the account, and with every address of the API in reach.
- **A strategy of our own** is an official extension point (`auth.strategies`). It gets the headers and the request, and returns the account or nobody.
- **SHA-256 without salt is enough**, because a token has 256 random bits and cannot be guessed or looked up in a table.

**Decision**: a strategy of our own. An address that is not on its list gets nobody, so whatever is added to the CMS later is closed for tokens.

## Form of a document

| Option | Result |
|---|---|
| The rows of Payload | They have helper fields, the text of a page is the internal state of an editor, and no schema describes them |
| The document of the contract | It has a Zod schema for each kind, from which a JSON Schema follows, and the CMS can already convert it in both directions |

**Decision**: the document of the contract, with `{ "id" }` for a picture.

## A lost upload

An upload cannot be repeated safely, because the CMS gives each picture a new name. A hash of the content would find it, but the same file may be uploaded twice on purpose, with different texts.
**Decision**: the sender gives each upload a key, and looks for it when the answer is lost.

## Commander

It has nested commands, help for each one and typed options without dependencies of its own. `parseArgs` of Node.js has neither commands nor help, and oclif loads its commands from files, which a single file does not have.
