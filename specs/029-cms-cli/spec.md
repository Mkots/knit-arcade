# Feature Specification: Command Line for the CMS

**Feature Branch**: `claude/project-thread-8s80mv`

**Created**: 2026-12-28

**Status**: Implemented and verified by tests. Review by a person is open

**Input**: [Issue 66](https://github.com/Mkots/knit-arcade/issues/66): personal access tokens in the CMS, and a command-line tool for agents, scripts and people. Uploading
pictures with it is mandatory.

## Boundaries

| Belongs here | Belongs to |
|---|---|
| Access tokens, what a request with one may reach, documents as files, the tool `knit-cms` and its release | this feature |
| Accounts, roles, permissions, drafts, publications, rules for pictures, audit | content-management |
| The content of a document and its limits | the feature that owns the kind |
| Players, balances, sessions, switches, cancelling a tournament | content-management, and never reachable with a token |

## Clarifications

### Session 2026-12-28

- Q: How does the tool reach a computer? → A: As one executable file for macOS and Linux, attached to the GitHub Release of Knit Arcade. (owner)
- Q: How long does a token live? → A: 30 days by default and 90 days at most. (owner)
- Q: What can be done with a token? → A: Only content: documents and pictures. (owner)
- Q: Which platforms? → A: macOS on Apple silicon, Linux on x64 and arm64. (decided by the design, delegated by the owner)
- Q: What happens to a scheduled publication when its token is revoked? → A: It stays, because it belongs to the administrator. The answer to the revocation names how many there are. (decided by the design, delegated by the owner)
- Q: Which permission does an upload need? → A: `content.edit`, as in the panel, also for pictures of games and items. An agent for the catalog needs both. (decided by the design, delegated by the owner)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Give an agent access (Priority: P1)

An administrator creates a token for an agent, chooses what it may do and for how long, and revokes it when it is no longer needed.

**Why this priority**: Without it, an agent needs a browser in which a person has signed in.

**Independent Test**: Create a token that may only edit content, use it in a direct request, revoke it, and use it again.

**Acceptance Scenarios**:

1. **Given** a signed-in administrator, **When** they create a token, **Then** they see its value exactly once.
2. **Given** a token for drafts, **When** it is used to publish, **Then** the request is refused, although its owner may publish.
3. **Given** a revoked token, **When** it is used, **Then** the request is refused.
4. **Given** a token of an owner, **When** it is used for players, roles, administrators or tokens, **Then** the request is refused.

---

### User Story 2 - Publish content from a terminal (Priority: P1)

An agent uploads pictures, writes a draft from a file, publishes it and reads the result, all with commands.

**Why this priority**: This is the reason for the feature. Without pictures, most documents cannot be published.

**Independent Test**: With only a token and local files, publish a banner with two pictures.

**Acceptance Scenarios**:

1. **Given** a picture file, **When** it is uploaded, **Then** the answer has an identifier that a document can use.
2. **Given** a document in a file, **When** it is saved, **Then** it is a draft and players see nothing.
3. **Given** somebody else saved meanwhile, **When** the agent saves on top of the older version, **Then** it is refused and learns who saved and when.
4. **Given** an incomplete document, **When** it is published, **Then** each reason is shown with its field.

---

### User Story 3 - Install one file (Priority: P2)

A person downloads one file from a release and runs it, without Node.js and without the repository.

**Why this priority**: The tool is only useful where it can be installed quickly.

**Independent Test**: Run the file of a release where no Node.js is found, and compare its version with the release.

**Acceptance Scenarios**:

1. **Given** a published release, **When** somebody opens it, **Then** it has one archive for each platform and their checksums.
2. **Given** a computer without Node.js, **When** the file is started, **Then** it works.

### Edge Cases

- A token is created for 91 days: refused (FR-001).
- The role of the owner loses a permission: the next request with the token is refused (FR-002).
- The owner of a token is deactivated and reactivated: the token is refused in between and works again after it, unless it has expired (FR-003).
- A document in a file has a field that does not exist: refused with its name, and nothing is saved (FR-006).
- One of three pictures is too large: two are uploaded, and the result says which one was refused (FR-012).
- The connection breaks after the upload arrived: the tool finds the picture and reports success (FR-013).
- The connection breaks and the picture is not found: the tool says that the result is unknown, and does not upload again (FR-013).
- The CMS leads to another address: the tool does not follow it, and the token is not sent there (FR-008).
- The platform is silent after a publication: the tool stops waiting and says that the result is not known yet (FR-010).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: Creating a token

`req:cms-cli/fr-001#1`

An active administrator who is signed in with their password MUST be able to create access tokens for themselves in the panel, each with a name of 1 to 80 characters, a lifetime of 1 to 90 whole days, with 30 as the default, and at least one permission. Only permissions that end in `.edit` or `.publish` can be chosen, and only those that the administrator has. Several tokens can exist at once. The value MUST be shown exactly once, have at least 256 random bits and the prefix `knitcms_`, and only its hash may be stored.

Needs: impl, test, test:cms-cli/fr-001-limits, test:cms-cli/fr-001-panel

#### FR-002: Rights of a token

`req:cms-cli/fr-002#1`

A request with a token MUST have exactly the permissions that both the token and, at the moment of the request, its owner have. The token MUST only be accepted in the header `Authorization`.

Needs: impl, test

#### FR-003: End of a token

`req:cms-cli/fr-003#1`

A request with a token that has expired, is revoked or belongs to an administrator who is not active MUST be refused, beginning with the next request. An administrator MUST see their own tokens with name, permissions, creation, expiry, time of last use to within 5 minutes, and revocation, and MUST be able to revoke them. With the permission `administrators.manage`, this also applies to the tokens of others. Nobody can see the value again, change a token, delete it, or undo a revocation. Scheduled publications stay, and the answer to a revocation MUST say how many this token has created that are still due.

Needs: impl, test, test:cms-cli/fr-003-others, test:cms-cli/fr-003-scheduled

#### FR-004: Reach of a token

`req:cms-cli/fr-004#1`

A request with a token MUST only reach documents, their publications, pictures, the description of the kinds, and the description of the token itself. Everything else of the CMS, including administrators, roles, tokens, the audit, players, balances, sessions, switches and commands, MUST refuse it, whatever permissions its owner has. A new address MUST be refused until it is added on purpose.

Needs: impl, test

#### FR-005: Tokens in the audit

`req:cms-cli/fr-005#1`

The creation and the revocation of a token MUST leave an audit entry with administrator, name, permissions and expiry. Each entry of the CMS about an action with a token MUST name the token beside the administrator, and a publication or withdrawal that was requested with one MUST leave such an entry too. The value of a token and its hash MUST NOT appear in the audit, a log or an answer other than the first one.

Needs: impl, test

#### FR-006: Documents as JSON

`req:cms-cli/fr-006#1`

The CMS MUST offer the draft of each kind in the form in which the platform receives the document, except that a picture is named by the identifier of its upload, also inside of a text. Creating and saving a draft in this form MUST follow the same rules as the form of the panel. When saving, a field that is missing at the top level MUST stay as it is, and `null` MUST empty it. A field that the kind does not have, and a value of a wrong type, MUST be refused with its place, and nothing may be saved.

Needs: impl, test, test:cms-cli/fr-006-unknown, test:cms-cli/fr-006-text, req:content-management/fr-007#*, req:content-management/fr-008#*

#### FR-007: Description of the kinds

`req:cms-cli/fr-007#1`

The CMS MUST list every kind of document with its name, whether it can be withdrawn and previewed, and what the request may do with it. For each kind it MUST offer a JSON Schema of the document with types, closed lists, limits and required values, as far as a schema can express them.

Needs: impl, test

#### FR-008: Sign-in of the tool

`req:cms-cli/fr-008#1`

The tool MUST take a token from the environment variable `KNIT_CMS_TOKEN`, or from its settings, where `auth login` stores it after the CMS has accepted it. `auth login` MUST read the token from the terminal without showing it, or from the standard input. The settings MUST only be readable by the user. `auth status` MUST show owner, permissions and expiry, and `auth logout` MUST remove the stored token. A token MUST NOT be accepted as an argument, printed or logged. It MUST only be sent to the address for which it was given, never to the target of a redirect, and never without encryption except to the own computer.

Needs: impl, test, test:cms-cli/fr-008-address, test:cms-cli/fr-008-secret

#### FR-009: Reading and saving documents

`req:cms-cli/fr-009#1`

The tool MUST list and read the documents of every kind, describe a kind, create a draft from a file or the standard input, save a change on top of a named version, take over definitions in force, and create a preview. Saving MUST NOT publish. A conflict MUST show who saved the latest version and when.

Needs: impl, test, test:cms-cli/fr-009-conflict

#### FR-010: Publishing from the tool

`req:cms-cli/fr-010#1`

The tool MUST publish and withdraw a named version, schedule both, cancel a schedule, and show the publications of a document. After a publication or withdrawal it MUST wait for the result, for 60 seconds unless told otherwise, and MUST show each reason of a refusal with its field. If there is no result in time, it MUST say so and name the publication.

Needs: impl, test, test:cms-cli/fr-010-refused, test:cms-cli/fr-010-silent

#### FR-011: Uploading a picture

`req:cms-cli/fr-011#1`

The tool MUST upload a local JPEG, PNG, WebP or AVIF file with a text alternative or the mark that it is decorative, one of which is demanded. The answer MUST have the identifier, the size in pixels and bytes, the type and the public address of the picture. A refusal MUST show the reason of the CMS.

Needs: impl, test, test:cms-cli/fr-011-refused, req:content-management/fr-019#*, req:content-management/fr-022#*

#### FR-012: Uploading several pictures

`req:cms-cli/fr-012#1`

The tool MUST upload all pictures that a JSON file lists, each with its own text alternative or mark, with paths relative to this file. It MUST check the list and that all files exist before the first upload. It MUST report the result of each file in the order of the list, MUST go on after a refused one, and MUST NOT exit with success unless all succeeded.

Needs: impl, test

#### FR-013: Lost answer

`req:cms-cli/fr-013#1`

If the answer to an upload is lost, the tool MUST look for the picture of this very upload and report success if it exists. Otherwise it MUST say that the result is unknown. It MUST NOT send a request that changes something a second time by itself. If the answer to another change is lost, it MUST say that the result is unknown.

Needs: impl, test, test:cms-cli/fr-013-unknown

#### FR-014: Managing pictures

`req:cms-cli/fr-014#1`

The tool MUST list and read pictures, change the text alternative or the mark, and delete a picture. The deletion of a picture that players see MUST be refused with the documents that use it.

Needs: impl, test, req:content-management/fr-019#*

#### FR-015: Output for programs

`req:cms-cli/fr-015#1`

With `--json`, each command MUST write exactly one JSON value to the standard output, also after a failure, where it has the code and the message of the error. Everything for people MUST go to the standard error then. The exit code MUST distinguish success, an unexpected failure, wrong input, a missing or insufficient token, something that does not exist, a conflict, a refused publication, a service that cannot be reached, and an unknown result. Without a terminal, the tool MUST NOT ask anything.

Needs: impl, test

#### FR-016: One executable file

`req:cms-cli/fr-016#1`

The tool MUST be one executable file for macOS on Apple silicon and for Linux with glibc on x64 and arm64, which works where no Node.js is installed. It MUST use the proxy of the environment and the certificates of the system.

Needs: impl, test

#### FR-017: Part of a release

`req:cms-cli/fr-017#1`

Each release MUST have one archive for each platform of FR-016 and a file with their SHA-256 checksums. `--version` MUST name the version of the release. Each file MUST be started on its platform before it is attached. A failure here MUST NOT keep the release from being deployed.

Needs: impl, test

### Key Entities

- **Access token**: name, owner, permissions, creation, expiry, last use and revocation. Its value is only known to the person who created it.
- **Document**: as in content-management, in the form of its contract.
- **Settings of the tool**: for each address of a CMS, one token.

## Success Criteria *(mandatory)*

### Measurable Outcomes

#### SC-001: From files to players

`req:cms-cli/sc-001#1`

With only a token and local files, a sequence of commands uploads two pictures, creates a banner that uses them, publishes it, and reads the state `accepted`, without a browser.

Needs: test

### Outcomes Checked by Hand

- **First use**: a person installs the tool, signs in and lists the games within 5 minutes, with the documentation only.

## Assumptions

- An agent gets an administrator account of its own, so that its actions stay apart from those of people.
- The tool and the CMS of the same release belong together. Other combinations can work and are not promised.
- An MCP server is out of scope. It could use the same tokens.
