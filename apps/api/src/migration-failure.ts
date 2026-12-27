/** What the log says about a failed migration or delivery. It can become public, so it has no value of a row, as `detail` would. */
export function describeFailure(error: unknown): Readonly<Record<string, unknown>> {
  if (!(error instanceof Error)) return { message: "Unknown error" };
  const [code, table, constraint] = ["code", "table", "constraint"].map((name): unknown =>
    Reflect.get(error, name),
  );
  // These messages of PostgreSQL quote the value that does not fit.
  const hasValue = typeof code === "string" && code.startsWith("22");
  return { message: hasValue ? "A value does not fit" : error.message, code, table, constraint };
}
