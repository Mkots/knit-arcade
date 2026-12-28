# Data Model: Platform Quality

Only the field measurement has a table. Everything else is a file that a run writes.

## Table `platform.web_vital_count`

| Column | Type | Rule |
|---|---|---|
| `day` | `date` | Day in UTC by the clock of the Platform API |
| `page_type` | `text` | Check: one of the six values of the [contract](contracts/http-api.md) |
| `device` | `text` | Check: `phone` or `desktop` |
| `metric` | `text` | Check: `lcp`, `inp` or `cls` |
| `bucket` | `smallint` | Check: from 0 to 10. Position in the list of ranges |
| `count` | `bigint` | Check: above 0 |

Primary key: (`day`, `page_type`, `device`, `metric`, `bucket`). It also serves the report and the deletion, so there is no other index. There is no column for anything else.

### Ranges

Upper limits, each included in its range. The last range has no upper limit. The targets are limits of a range, so it is exact whether 75 percent of the values meet them.

| Metric | Upper limits |
|---|---|
| `lcp`, ms | 500, 1000, 1500, 2000, **2500**, 3000, 4000, 5000, 7500, 10 000 |
| `inp`, ms | 50, 100, 150, **200**, 300, 400, 500, 750, 1000 |
| `cls` | 0.01, 0.025, 0.05, **0.1**, 0.15, 0.25, 0.5, 1 |

The ranges are part of the contract package. Changing them needs a new version of the contract, because old counts cannot be converted.

### Writing, retention, deletion

- One statement inserts all values of a message with `on conflict … do update set count = count + 1`. Its rows are sorted by the primary key, so that two messages never wait for each other in a circle.
- At its start and then every hour, the Platform API deletes rows with `day < today − 90`. Repeating it changes nothing.
- An account has no rows here, so its export and deletion do not concern this table.
- The table holds at most `90 × 6 × 2 × 30 = 32 400` rows.
- The migration only adds a table, so an earlier release works with it.

## Report of field values

For each page type, device and metric over the 28 days before today: the number of values `n`, the first range at which the running sum reaches `0.75 × n`, and the verdict. It is `met` if the counts of all
ranges up to the target are at least `0.75 × n`, otherwise `missed`, and `not enough data` if `n < 200`.

## File `reports/quality/<layer>.json`

One for each heavy layer, validated when it is written and read. A new run replaces it. A small run writes `<layer>-small.json`, so it never takes the place of a full one. Several computers can share a run: each writes `<layer>-<number>-of-<count>.json`, and only all parts of one commit together are a complete run. The directory `reports/` is not part of the repository.

| Field | Rule |
|---|---|
| `layer` | `property`, `pages`, `simulation` or `load`. The workflow CI judges the other layers of FR-001 |
| `size` | `small` or `full`. Only `full` counts |
| `part` | Optional `number` and `of`. The run has the worst verdict of its parts |
| `commit` | 40 hexadecimal digits. A run on changed files that are not committed writes `dirty: true`, and never counts |
| `startedAt`, `endedAt` | Instants. A file without `endedAt` is an interrupted run |
| `verdict` | `running`, `passed`, `failed` or `invalid`. The file is written as `running` at the start |
| `seeds` | Integers, empty without chance |
| `environment` | Type and number of processors, memory, version of Node.js, and for load the limits of each service |
| `measures` | List of `name`, `value`, `unit`, `limit`, `met`, and optional `page`, `device`, `profile`, `season`, `seed` |

States: `running → passed | failed | invalid`. A run that is killed stays `running` and counts as failed. The evaluation gives each layer one of `passed`, `failed`, `missing`, `outdated`.
