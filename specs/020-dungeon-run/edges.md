# Edge cases: Dungeon Run

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What was decided about edge cases, and what is still open. `/specknit-edges` proposes the cases, and `specknit edges` shows
where each one stands. The tests of an accepted case are in `scenarios.md`, on a line with the same name and requirement.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|------|-------------|----------|----------|--------|--------|------------|-----------------|
| The generator finds no valid floor in 200 tries | FR-002 | accepted | The run starts with the fixed layout for this floor, which fulfils FR-001 and FR-002 | spec.md#edge-cases | | | 1-670e8ec3 |
| The hero moves against a wall in the first turn | FR-004 | accepted | The move is answered as impossible. Position, health, monsters and the number of turns stay | spec.md#edge-cases | | | 1-d48ec341 |
| Two moths want the same free cell | FR-005 | accepted | The one with the lower number stands there. The other one takes the next closer free cell, or stays | spec.md#edge-cases | | | 1-731b9f14 |
| Two moths attack a hero with 1 health | FR-006 | accepted | The first one takes it. The second one does nothing, and the health is 0 | spec.md#edge-cases | | | 1-e736c5db |
| The player leaves on floor 4 with 3 chests and 7 health | FR-008 | accepted | The score is 360 + 120 = 480, with nothing for health | spec.md#edge-cases | | | 1-606792a5 |
| The hero takes the stairs of floor 5 in turn 300 | FR-009 | accepted | The run is completed, and the health counts for the score | spec.md#edge-cases | | | 1-5f39243a |
| The hero loses the last health in turn 300 | FR-009 | accepted | The run is defeated, and no continue is allowed | spec.md#edge-cases | | | 1-5f39243a |
| The player decides for 30 seconds after 599 seconds of play | FR-009 | accepted | After the continue, 1 second of play is left | spec.md#edge-cases | | | 1-5f39243a |
| A defeat with monsters or walls on all eight cells around the hero | FR-010 | accepted | The hero has 5 health on the same cell. All these monsters are gone, and the walls are still there | spec.md#edge-cases | | | 1-d9126b39 |
| A command arrives after the end of the run | FR-012 | accepted | It is refused, and outcome and score stay | spec.md#edge-cases | | | 1-9a994349 |
| A key is held down while the answer takes 1 second | FR-013 | accepted | One command is sent, and the next one only after the answer | spec.md#edge-cases | | | 1-47f729d1 |
| The browser cannot draw the picture | FR-015 | accepted | The game says so, and a run can be finished with texts and buttons | spec.md#edge-cases | | | 1-d735a389 |
| The journal names an unknown colour | FR-016 | accepted | The hero has the first colour. Runs, deepest floor and tutorial are kept | spec.md#edge-cases | | | 1-3a59c1fa |
| The journal has format 2 and the game knows format 1 | FR-017 | accepted | The run is playable, the game shows defaults and never saves | spec.md#edge-cases | | | 1-d485929d |
| Another device saved 3 runs in between | FR-017 | accepted | With one own unsaved run, the number is 4 higher than before, and the deeper floor of both counts | spec.md#edge-cases | | | 1-d485929d |
| The platform names no quest and no achievement | FR-018 | accepted | The part for quests and achievements is not shown | spec.md#edge-cases | | | 1-c5ef5d67 |
| The platform declines a continue because of the balance | FR-019 | accepted | The game names the reason, the offer stays, and ending the run is possible | spec.md#edge-cases | | | 1-e16e4ad0 |
| The run ends because of a technical failure | FR-019 | accepted | The game says so and shows no score | spec.md#edge-cases | | | 1-e16e4ad0 |
| The player ends the run while a continue is offered on floor 3 with 3 chests | FR-019 | accepted | The end screen shows a defeat with a score of 240 + 120 = 360 | spec.md#edge-cases | | | 1-e16e4ad0 |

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
