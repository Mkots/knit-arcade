# Contract: Command Line

The interface of `knit-cms` for people and programs. The requirements are in the [specification](../spec.md).

## Commands

| Command | What it does |
|---|---|
| `auth login`, `auth status`, `auth logout` | Store a token, show whose it is, remove it |
| `kinds`, `doc fields <kind>` | List the kinds, show the JSON Schema of one |
| `doc list <kind> [--limit <n>] [--page <n>]` | List documents |
| `doc get <kind> <id>` | Read the draft |
| `doc create <kind> --file <path>` | Create a draft. `-` reads the standard input |
| `doc update <kind> <id> --file <path> [--version <n>]` | Save on top of a version. It is taken from the file if this is the answer of `doc get`. One of both is demanded |
| `doc publish <kind> <id> --version <n> [--wait <seconds>]`, `doc withdraw …` | Send a version, and wait for the result |
| `doc schedule <kind> <id> --version <n> [--publish-at <time>] [--withdraw-at <time>]` | Times in ISO 8601 with a zone |
| `doc cancel <kind> <id> <publication>` | Cancel a schedule |
| `doc status <kind> <id>` | The publications of a document, the newest first |
| `doc preview <kind> <id> --version <n>`, `doc take-over <kind>` | As in the panel |
| `picture upload <file> (--alt <text> \| --decorative)` | Upload one |
| `picture upload --manifest <path>` | Upload several |
| `picture list [--limit <n>] [--page <n>]`, `picture get <id>` | Read pictures |
| `picture update <id> (--alt <text> \| --decorative)`, `picture delete <id>` | Change or delete one |

Everywhere: `--json` and `--help`. `knit-cms --version` shows the version of the tool, and after a command `--version` is that of a document. `<path>` of a document has either the document itself, or the whole answer of `doc get`, recognized by its `document` and `version`.

A manifest is a list, with paths relative to it:

```json
[{ "file": "cover.webp", "alt": "A sheep on a meadow" }, { "file": "pattern.png", "decorative": true }]
```

## Environment

| Variable | Meaning |
|---|---|
| `KNIT_CMS_TOKEN` | The token. It wins over a stored one |
| `KNIT_CMS_URL` | The origin of the CMS, `https://cms.knit-arcade.win` by default. Without encryption only for `localhost`, `127.0.0.1` and `[::1]` |
| `XDG_CONFIG_HOME` | Where the settings are, `~/.config` by default: `knit-cms/hosts.json` with the mode 0600 |

## Output with `--json`

One value on the standard output, and a line break. A failure is `{ "error": { "code", "message", "reasons"?, "latest"?, "publication"? } }`. `reasons` has `{ field, code, message }`, `latest` has
`{ version, savedAt, savedBy }`, and `publication` is an identifier. `--help` gives `{ "help" }`, and `--version` gives `{ "version" }`.

| Command | Value |
|---|---|
| `auth status`, `auth login` | The answer of `/access-tokens/current` with `url` |
| `kinds`, `doc fields` | The answers of the CMS |
| `doc list` | `{ documents: [{ id, title, version, savedAt }], page, totalPages, total }` |
| `doc get`, `doc create`, `doc update` | `{ id, version, savedAt, savedBy, document }` |
| `doc publish`, `doc withdraw` | `{ id, state, version, operation, reasons, currentVersion, dueAt, answeredAt }` |
| `doc status` | `{ publications: [ … ] }` |
| `doc schedule`, `doc cancel`, `doc preview`, `doc take-over` | The answers of the CMS |
| `picture upload`, `get`, `update` | `{ id, url, width, height, bytes, type, alt, decorative }` |
| `picture upload --manifest` | `{ results: [{ file, picture } \| { file, error }] }`, also if some failed |
| `picture list` | `{ pictures: [ … ], page, totalPages, total }` |
| `picture delete`, `auth logout` | `{ "deleted": "<id>" }`, `{ "url": "…" }` |

## Exit codes

| Exit code | `code` | Meaning |
|---|---|---|
| 0 | | Done |
| 1 | `unexpected` | A defect, or an answer that the tool does not understand |
| 2 | `invalid_input` | Wrong use, an unreadable file, or a document or picture that the CMS refuses |
| 3 | `unauthorized`, `forbidden` | No valid token, or not enough rights |
| 4 | `not_found` | It does not exist |
| 5 | `conflict` | Somebody saved meanwhile, or the picture is in use |
| 6 | `refused` | The platform refused the publication, or a newer version is in force |
| 7 | `unavailable` | The CMS or the platform cannot be reached, and nothing was changed |
| 8 | `unknown_result` | It may have happened. Look before you repeat it |

If only some pictures of a manifest failed, the exit code is that of the first failure. After a missing right or while the CMS cannot be reached, the pictures that are left are not tried, and each
has an error that says so.

After a change that the CMS answers with 500, 502 or 504, the result is unknown, because it can fail after it saved or sent something.

A schedule of an incomplete document is refused like a publication, with the exit code 6. The CMS answers it with success, so the tool reads the state of the last publication.
