# Research: Daily Quests

Checked on 2026-12-27: the documents of this repository, the schema and routes that exist, and the version of `fast-check` in the registry of npm (5.0.1). The limits of the targets were computed for medians from 100 to 1000 and 1 to 40 sessions a
day: no quest that keeps to the usual performance needs more than 10 sessions. The feature chooses no library of its own. Not checked: any measurement, and whether players like the targets.

## Computing the progress again

- **Decision**: Compute the progress from the settled sessions of the day each time.
- **Rationale**: Repetition, order, creation after the first session and the count of different games need no code of their own. A day has few sessions.
- **Alternatives**: Adding up with each event needs a table of counted sessions for each quest, and a special case for quests that are created late.

## Creation on demand

- **Decision**: Create a day with the first request or the first settled session.
- **Rationale**: No run over all accounts at midnight, and no rows for players who do not play.
- **Alternatives**: A job at midnight creates a peak, and a failure of it takes the quests from everybody.

## Chance from a hash

- **Decision**: SHA-256 of account, day, difficulty and purpose, with the functions of Node.js.
- **Rationale**: Repeatable without a stored seed, different for each player, and not steerable by the player.
- **Alternatives**: `Math.random` cannot be explained later. A generator with a seed is more code for six choices.

## Median, not mean

- **Decision**: The lower median of the last 14 days, within fixed limits.
- **Rationale**: One very long evening or one very good session does not raise the targets for two weeks.
- **Alternatives**: A mean is easier to explain and follows outliers. A model of the skill cannot be explained in one sentence.

## Closed conditions, editable texts

- **Decision**: Kinds, targets and rewards are code. Administrators edit texts and a switch.
- **Rationale**: Choice C17 of the [design](../../docs/design/decisions.md): the economy stays calculable.
- **Alternatives**: Free conditions need an editor for rules, its checks, and a simulation for each change.

## News by asking again

- **Decision**: The page of the game asks again by the one schedule of game-integration, after 1, 2, 4, 6 and 9 seconds. This feature only gives the query and the component.
- **Rationale**: No new channel, and nothing is announced twice.
- **Alternatives**: A schedule in each feature asks twice as often at different moments and announces the same result in pieces.
