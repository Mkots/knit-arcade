# Edge cases: Lobby, Banners, Targeting, Editorial Pages and Search Engines

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What was decided about edge cases, and what is still open. `/specknit-edges` proposes the cases, and `specknit edges` shows
where each one stands. The tests of an accepted case are in `scenarios.md`, on a line with the same name and requirement.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|------|-------------|----------|----------|--------|--------|------------|-----------------|
| A player reaches level 10 while the lobby is open, with a banner for levels 10 to 20 | FR-002 | accepted | The open page stays as it is. The next load shows the banner | spec.md#edge-cases | | | 1-b2ac4e73 |
| Two banners with priority 50, one without a range and one for levels 10 to 20 | FR-003 | accepted | A player of level 15 sees the one for levels 10 to 20 first | spec.md#edge-cases | | | 1-868e3d10 |
| The only banner leads to a game that was hidden an hour ago | FR-004 | accepted | The built-in banner is shown, and it leads to the games | spec.md#edge-cases | | | 1-445b485f |
| The picture of a banner answers with 404 | FR-005 | accepted | Title, text and button are readable at the same place, and nothing moves | spec.md#edge-cases | | | 1-d4df8f32 |
| The first of six banners leads to a cancelled tournament | FR-006 | accepted | The other five are shown in their order | spec.md#edge-cases | | | 1-4711d88e |
| A visitor scrolls past a banner, once without and once with reduced motion | FR-005 | accepted | Without it, the picture moves at most 12 pixels in its frame, and the text stands still. With it, nothing moves | spec.md#edge-cases | | | 1-d4df8f32 |
| A tournament ended a minute ago and is still being closed | FR-009 | accepted | It is not in the lobby, and a scheduled one takes its place | spec.md#edge-cases | | | 1-fbbfad63 |
| No tournament is running or scheduled | FR-009 | accepted | The section says so and links to the list of tournaments | spec.md#edge-cases | | | 1-fbbfad63 |
| A guest loads the lobby, signs in and goes back within 60 seconds | FR-011 | accepted | They see the lobby of a player and never the stored one of a guest | spec.md#edge-cases | | | 1-6c25fd4b |
| A request has an expired sign-in session | FR-011 | accepted | The content of a guest, marked as private and as not to be stored | spec.md#edge-cases | | | 1-6c25fd4b |
| The tournaments answer after 5 seconds | FR-013 | accepted | The lobby arrives after about 2 seconds with all other sections, and this one offers to try again | spec.md#edge-cases | | | 1-859507aa |
| The backend has been down for 59 minutes, and then for 61 | FR-014 | accepted | First the last public banners with a remark, then the built-in banner | spec.md#edge-cases | | | 1-75827c03 |
| The web application starts while the backend is down | FR-014 | accepted | The built-in banner and a message, marked as a temporary failure | spec.md#edge-cases | | | 1-75827c03 |
| Two pages for the address help are published at the same time | FR-015 | accepted | Exactly one is accepted, and the other one is refused because the address is taken | contracts/definitions.md#reasons-for-refusing | | | 1-782f5b65 |
| A page has a link that starts with javascript: | FR-016 | accepted | The publication is refused and names the place of the link | contracts/definitions.md#reasons-for-refusing | | | 1-7ffbe963 |
| The site map is read while the backend is down and nothing was kept | FR-019 | accepted | A temporary failure, and no list | spec.md#edge-cases | | | 1-eca54946 |
| A preview link is opened after 9 and after 11 minutes | FR-020 | accepted | First the draft, then the answer for a missing address | spec.md#edge-cases | | | 1-07edbd1d |

- **Case**: the input or the sequence of events, such as `Withdraw $9.99 with sufficient funds`. Do not rename it, because
  `scenarios.md` and `tasks.md` refer to it by this name.
- **Requirement**: one number such as `FR-001`.
- **Decision**: `accepted` if the expected result is defined, `open` until somebody decides, `dismissed` if the case is
  left out on purpose, `not applicable` if it cannot happen.
- **Expected**: the result that can be observed, or the question while the case is open.
- **Source**: the document that defines the result, such as `spec.md#clarifications` or `contracts/api.md`. An accepted
  case needs it.
- **Reason**: why a case is dismissed or not applicable. Both need it.
- **Decided by**: the person, with a date if you like. A dismissed case needs it.
- **Checked against**: the fingerprint of the requirement that `specknit edges` shows. If the requirement changes
  afterwards, the case needs another look.
