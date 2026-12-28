# The CMS from a Terminal

`knit-cms` uploads pictures, and writes, publishes and schedules the documents of the CMS. It is made for agents and scripts, and works for people too. All commands,
their output and the exit codes are in the [contract](../specs/029-cms-cli/contracts/command-line.md), and `knit-cms --help` lists them.

## Install

Each [release](https://github.com/Mkots/knit-arcade/releases) has one archive for each platform. It has a single file, which needs no Node.js.

| Computer | Archive |
|---|---|
| Mac with Apple silicon | `knit-cms-macos-arm64.tar.gz` |
| Linux on x64 | `knit-cms-linux-x64.tar.gz` |
| Linux on arm64 | `knit-cms-linux-arm64.tar.gz` |

```sh
archive=knit-cms-linux-x64.tar.gz
release=https://github.com/Mkots/knit-arcade/releases/latest/download
curl --fail --location --remote-name-all "$release/$archive" "$release/knit-cms-checksums.txt"
grep "$archive" knit-cms-checksums.txt | sha256sum --check   # on a Mac: shasum --algorithm 256 --check
tar -xzf "$archive"
mkdir -p ~/.local/bin && mv knit-cms ~/.local/bin/           # this directory has to be in PATH
knit-cms --version
```

With the GitHub CLI, this replaces the line with `curl`: `gh release download --repo Mkots/knit-arcade --pattern "$archive" --pattern knit-cms-checksums.txt`.

- **Linux** needs glibc, so Alpine does not work, and the library libatomic: `apt-get install libatomic1` on Debian and Ubuntu.
- **macOS** stops a file that a browser has downloaded, because it is not notarized. Allow it once in the system settings under "Privacy & Security", or with
  `xattr -d com.apple.quarantine knit-cms`. A download with `curl` is not stopped.

Use the version that belongs to the release in production. Other combinations are not promised.

## Get a token

1. **Give an agent an account of its own**, so that the audit tells it apart from people. Somebody who manages administrators invites it in the panel under "Administrators",
   opens the link in a private window, and sets a password.
2. **Choose its role.** Editor may edit everything, and publish banners, promotions, pages and settings. Game operator may edit everything, and publish games, rewards and
   tournaments. Never give an agent the role Owner. The [table of permissions](../specs/023-content-management/spec.md#permissions-and-start-roles) has the details.
3. **Create the token**: sign in to the panel as this account, open [Access tokens](https://cms.knit-arcade.win/admin/access-tokens), and choose a name, a lifetime of at most
   90 days, and only the permissions that the task needs. An upload always needs `content.edit`, also for the pictures of a game.
4. **Copy the value at once.** Nobody can see it again.

A token can do what both itself and its account may do at that moment. It never reaches players, balances, administrators or the audit.

## Sign in

```sh
knit-cms auth login    # asks for the token, and stores it where only you can read it
knit-cms auth status   # whose it is, what it may do, and when it expires
knit-cms auth logout   # removes it from this computer. It stays valid until it is revoked
```

A program puts the token into the environment variable `KNIT_CMS_TOKEN` instead. Never write a token into a command, a file of a repository or a chat.

## Upload pictures

One picture, with a text for those who cannot see it, or with `--decorative` if it says nothing:

```sh
knit-cms picture upload cover.webp --alt "A sheep on a meadow"
```

Several, with a list whose paths are relative to it:

```json
[
  { "file": "cover.webp", "alt": "A sheep on a meadow" },
  { "file": "pattern.png", "decorative": true }
]
```

```sh
knit-cms picture upload --manifest pictures.json
```

The answer has the identifier of each picture. A document names a picture with it: `{ "id": "…" }`. If only some were refused, the others are there: upload only the rest
again.

## Write and publish

```sh
knit-cms kinds                                          # what there is, and what you may do with it
knit-cms doc fields banners                             # the JSON Schema of a document
knit-cms doc create banners --file banner.json          # saves a draft, and answers with its identifier and version

knit-cms doc get banners <id> --json > banner.json      # read it, change "document" in the file,
knit-cms doc update banners <id> --file banner.json     # and save it on top of this version

knit-cms doc preview banners <id> --version 2           # only for kinds with a preview
knit-cms doc publish banners <id> --version 2           # waits for the answer of the platform
knit-cms doc status banners <id>
```

- Saving never publishes. Players see a document after `doc publish`.
- `doc update` keeps a field that the file does not have, and empties one that is `null`.
- If somebody else saved meanwhile, the update is refused and says who. Read the document again, and repeat your change on top of it.

Times need a zone. `Z` is UTC, as in the panel:

```sh
knit-cms doc schedule banners <id> --version 2 --publish-at 2027-05-01T18:00:00Z --withdraw-at 2027-05-08T18:00:00Z
knit-cms doc cancel banners <id> <publication>
```

A schedule belongs to the account. It stays when the token expires or is revoked.

## In scripts

With `--json`, every command writes one JSON value to the standard output, also when it fails. The
[exit code](../specs/029-cms-cli/contracts/command-line.md#exit-codes) says what happened.

```sh
picture=$(knit-cms picture upload cover.webp --alt "A sheep on a meadow" --json | jq --raw-output .id)
```

Exit code 8 means that nobody knows whether it was done. Look first, with `picture list` or `doc status`, and only then repeat it.

## In cloud sessions and in CI

| Where | What to set |
|---|---|
| Cloud session of an agent | In its environment: the variable `KNIT_CMS_TOKEN`, and `cms.knit-arcade.win` among the allowed hosts. For the installation also `github.com` and `release-assets.githubusercontent.com` |
| GitHub Actions | A secret of the repository or of an environment, passed only to the step that needs it: `env: { KNIT_CMS_TOKEN: "${{ secrets.KNIT_CMS_TOKEN }}" }` |

Everybody who can use such an environment can use the token. So give each place a token of its own, with few permissions and a short life. Then one can be revoked without the others.

## A token has leaked

1. Revoke it at once under [Access tokens](https://cms.knit-arcade.win/admin/access-tokens). It is refused from the next request on. Whoever manages administrators can revoke the
   tokens of all.
2. The answer says how many publications this token has scheduled that are still due. Look at them, and cancel what you do not know.
3. Look at the audit in the panel, "In the CMS". Every action with a token names it. This needs the permission `audit.read`, which Owner and Auditor have.
4. Undo what was changed: publish an earlier content again, or withdraw it.
5. Create a new token, and replace it where the old one was.
