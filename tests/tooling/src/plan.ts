import { z } from "zod";

/** The only form of the plan that CI understands. Another one stops the run instead of leaving something out. */
const PLAN_VERSION = 1;

const unitSchema = z.object({
  id: z.string().min(1),
  task: z.string().startsWith("test:"),
  /** The program and its arguments. Nothing of it is ever read by a shell. */
  command: z.tuple([z.string().min(1)], z.string()),
  shard: z.object({ index: z.int().positive(), total: z.int().positive() }).nullable(),
});
const planSchema = z.object({
  execution: z.object({
    version: z.literal(PLAN_VERSION),
    state: z.enum(["ready", "nothing", "unresolved"]),
    scope: z.string(),
    fallback: z.array(z.unknown()),
    units: z.array(unitSchema),
    suites: z.object({ selected: z.int().nonnegative(), total: z.int().positive() }),
    problems: z.array(z.unknown()),
  }),
});

type Unit = z.infer<typeof unitSchema>;
export type Execution = z.infer<typeof planSchema>["execution"];

export const groupSchema = z.object({
  name: z.string(),
  /** The runner needs the operating system of the servers in the tests. */
  pier: z.boolean(),
  /** The tests need built applications. */
  build: z.boolean(),
  /** The tests leave what the browser showed. */
  browser: z.boolean(),
  /** Whether the units may run next to each other. The others share ports or stores. */
  together: z.boolean(),
  units: z.array(unitSchema.pick({ id: true, command: true })),
});
/** What one runner does. */
export type Group = z.infer<typeof groupSchema>;

/** Reads what `specknit tests --json` answered, and refuses every plan that is not certain. */
// [impl:fast-verification/fr-009#1]
export function readPlan(text: string, { isFull }: { readonly isFull: boolean }): Execution {
  const { execution } = planSchema.parse(JSON.parse(text));
  const { state, scope, units, suites, problems } = execution;
  if (state === "unresolved" || problems.length > 0) {
    throw new Error(`Specknit cannot say what has to run: ${JSON.stringify(problems)}`);
  }
  if ((state === "nothing") !== (units.length === 0)) {
    throw new Error(`The plan is ${state} and has ${units.length} units`);
  }
  if (isFull && (scope !== "full" || suites.selected !== suites.total)) {
    throw new Error(`Only ${suites.selected} of ${suites.total} suites are in the full plan`);
  }
  requireAllParts(units);
  return execution;
}

/** Each part of a divided suite exactly once. */
function requireAllParts(units: readonly Unit[]): void {
  if (new Set(units.map(({ id }) => id)).size !== units.length) {
    throw new Error("The plan names a unit twice");
  }
  const divided = units.filter(({ shard }) => shard !== null);
  const suites = Map.groupBy(divided, ({ id }) => id.replace(/-\d+-of-\d+$/, ""));
  for (const [suite, parts] of suites) {
    const found = parts.map(({ shard }) => shard?.index ?? 0).toSorted((a, b) => a - b);
    const total = parts[0]?.shard?.total ?? 0;
    if (found.length !== total || found.some((index, place) => index !== place + 1)) {
      throw new Error(`The plan has the parts ${found.join(", ")} of ${total} of ${suite}`);
    }
  }
}

/** Units that need less time than the preparation of a runner share one. Every other unit has its own. */
const SHARED: readonly (readonly [name: string, fits: (unit: Unit) => boolean])[] = [
  [
    "unit and contract",
    ({ task }) => ["test:unit", "test:contract", "test:tooling"].includes(task),
  ],
  ["quality", ({ task }) => task === "test:quality"],
  ["e2e cms and memory-grid", ({ id }) => /-e2e-(?:cms|memory-grid)-/.test(id)],
];

/** Divides the units between runners. The longest ones come first, in case runners are scarce. */
export function divideUnits(units: readonly Unit[]): Group[] {
  const groups = Map.groupBy(
    units,
    (unit) => SHARED.find(([, fits]) => fits(unit))?.[0] ?? nameUnit(unit),
  );
  return [...groups]
    .map(([name, members]) => {
      const has = (task: string) => members.some((unit) => unit.task === task);
      return {
        name,
        pier: has("test:infrastructure"),
        build: has("test:infrastructure") || has("test:quality") || has("test:e2e"),
        browser: has("test:e2e"),
        together: has("test:unit") || has("test:contract"),
        units: members.map(({ id, command }) => ({ id, command })),
      };
    })
    .toSorted((a, b) => rank(a) - rank(b));
}

function rank({ browser, pier, together }: Group): number {
  if (browser) return 0;
  if (pier) return 1;
  return together ? 3 : 2;
}

function nameUnit({ id, task, shard }: Unit): string {
  const kind = task.replace("test:", "");
  const domain = /-e2e-(.+)-tests-/.exec(id)?.[1];
  const name = domain === undefined ? kind : `${kind} ${domain}`;
  return shard === null ? name : `${name} ${shard.index} of ${shard.total}`;
}
