# Scenarios: Command Line for the CMS

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-28

What a visitor can see, and which tests show it. `specknit scenarios` reads the table and puts the results next to it.
Add a line for each outcome that matters and change those that are there. Keep the line of a kind that does not apply,
with `no`, so that a reader knows that it was considered.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| An administrator creates a token, sees its value once and uses it | success | yes | FR-001 | contracts/cms-api.md | test:cms-cli/fr-001 | | no |
| A token is created for 91 days | validation | yes | FR-001 | contracts/cms-api.md | test:cms-cli/fr-001-limits | | no |
| Somebody creates a token in the panel, copies it and revokes it | success | yes | FR-001 |  | test:cms-cli/fr-001-panel | | no |
| The role of the owner loses a permission | permission | yes | FR-002 | contracts/cms-api.md | test:cms-cli/fr-002 | | no |
| The owner of a token is deactivated and reactivated | permission | yes | FR-003 | contracts/cms-api.md | test:cms-cli/fr-003 | | no |
| Only who manages administrators sees and revokes the tokens of others | permission | yes | FR-003 | contracts/cms-api.md | test:cms-cli/fr-003-others | | no |
| A revocation leaves scheduled publications and names how many are due | success | yes | FR-003 | contracts/cms-api.md | test:cms-cli/fr-003-scheduled | | no |
| A token of an owner reaches content, and nothing else of the CMS | permission | yes | FR-004 | contracts/cms-api.md | test:cms-cli/fr-004 | | no |
| The audit names the token of each action, and never its value | privacy | yes | FR-005 | contracts/cms-api.md | test:cms-cli/fr-005 | | no |
| A draft is created, read and changed as the document of the platform | success | yes | FR-006 | contracts/cms-api.md | test:cms-cli/fr-006 | | no |
| A text with a picture is read and written with the identifier of its upload | success | yes | FR-006 | contracts/cms-api.md | test:cms-cli/fr-006-text | | no |
| A document in a file has a field that does not exist | validation | yes | FR-006 | contracts/cms-api.md | test:cms-cli/fr-006-unknown | | no |
| Every kind is described with its permissions and a schema that fits its documents | success | yes | FR-007 | contracts/cms-api.md | test:cms-cli/fr-007 | | no |
| The tool signs in, shows the token without its value, and signs out | success | yes | FR-008 | contracts/command-line.md | test:cms-cli/fr-008 | | no |
| The CMS leads to another address | permission | yes | FR-008 | contracts/command-line.md | test:cms-cli/fr-008-address | | no |
| A token is refused as an argument, and is never printed | privacy | yes | FR-008 | contracts/command-line.md | test:cms-cli/fr-008-secret | | no |
| Documents are listed, read, created and saved from files | success | yes | FR-009 | contracts/command-line.md | test:cms-cli/fr-009 | | no |
| Somebody else saved meanwhile, and the tool says who and when | concurrency | yes | FR-009 | contracts/command-line.md | test:cms-cli/fr-009-conflict | | no |
| A version is published, scheduled, cancelled and withdrawn, and the tool waits for the result | success | yes | FR-010 | contracts/command-line.md | test:cms-cli/fr-010 | | no |
| A refused publication shows each reason with its field | validation | yes | FR-010 | contracts/command-line.md | test:cms-cli/fr-010-refused | | no |
| The platform is silent after a publication | failure | yes | FR-010 | contracts/command-line.md | test:cms-cli/fr-010-silent | | no |
| A picture is uploaded with its text alternative and can be used in a document | success | yes | FR-011 | contracts/command-line.md | test:cms-cli/fr-011 | | no |
| A picture without text alternative or against the rules of the CMS is refused with the reason | validation | yes | FR-011 | contracts/command-line.md | test:cms-cli/fr-011-refused | | no |
| One of three pictures is too large | failure | yes | FR-012 | contracts/command-line.md | test:cms-cli/fr-012 | | no |
| The connection breaks after the upload arrived | recovery | yes | FR-013 | contracts/command-line.md | test:cms-cli/fr-013 | | no |
| The connection breaks and the picture is not found | failure | yes | FR-013 | contracts/command-line.md | test:cms-cli/fr-013-unknown | | no |
| Pictures are listed, read, changed and deleted, but not while players see them | success | yes | FR-014 | contracts/command-line.md | test:cms-cli/fr-014 | | no |
| Each command writes one JSON value and has an exit code for each kind of failure | success | yes | FR-015 | contracts/command-line.md | test:cms-cli/fr-015 | | no |
| The file runs where no Node.js is installed | success | yes | FR-016 | contracts/command-line.md | test:cms-cli/fr-016 | | no |
| A release builds, starts and attaches a file for each platform, and its deployment does not wait for that | success | yes | FR-017 |  | test:cms-cli/fr-017 | | no |
| A banner with two pictures reaches players with a token and local files only | success | yes | SC-001 | contracts/command-line.md | test:cms-cli/sc-001 | | no |

- **Applies**: `yes`, `no`, or `?` until it is decided.
- **Requirement**: one number such as `FR-001`.
- **Contract**: a file in this directory, such as `contracts/api.md`. Leave it empty if there is none.
- **Tests**: IDs without a revision, separated by commas. The requirement has to list each of them under `Needs:`. Give
  an outcome a test of its own, for example `test:cms-cli/fr-001-declined`.
- **Projects**: the Playwright projects that have to pass, such as `phone`. Results in others do not count. If it is
  empty, the tests have to pass in every project where they run, and in those that `specknit.toml` demands.
- **Reason**: an optional column that says why a scenario needs fewer projects than `specknit.toml` demands.
- **ID**: an optional column for names that repeat or change, with a value such as `S001` for each line.
- **Reviewed**: `yes` when a person has read the tests and found that they check this outcome, with a name and a date if
  you like. Set it back to `no` when the requirement or a test changes. `specknit scenarios approve` records the review
  together with what was read, so that `specknit scenarios` can tell when it is out of date.
