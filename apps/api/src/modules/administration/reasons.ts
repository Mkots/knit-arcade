import type { Reason } from "@knit-arcade/contracts";
import { z } from "zod";

type Parsed<Document> =
  | { readonly status: "valid"; readonly document: Document }
  | { readonly status: "refused"; readonly reasons: Reason[] };

type Path = readonly PropertyKey[];

/** Checks the form of a document, and names everything that is wrong with it at once. */
// [impl:content-management/fr-013#1]
export function parseDocument<Document>(
  schema: z.ZodType<Document>,
  document: unknown,
): Parsed<Document> {
  const parsed = schema.safeParse(document, { reportInput: true });
  if (parsed.success) return { status: "valid", document: parsed.data };
  return {
    status: "refused",
    reasons: parsed.error.issues.flatMap((issue) => toReasons(issue, [])),
  };
}

function toReasons(issue: z.core.$ZodIssue, parent: Path): Reason[] {
  const path = [...parent, ...issue.path];
  if (issue.code === "unrecognized_keys") {
    const message = "This field does not exist";
    return issue.keys.map((key) => toReason([...path, key], "unknown_field", message));
  }
  if (issue.code === "invalid_key" || issue.code === "invalid_element") {
    return issue.issues.flatMap((nested) => toReasons(nested, path));
  }
  if (issue.code === "invalid_union") {
    // The form that comes closest explains best what is wrong.
    const [closest] = issue.errors.toSorted((one, other) => one.length - other.length);
    if (closest !== undefined) return closest.flatMap((nested) => toReasons(nested, path));
    return [toReason(path, codeOfValue(issue), issue.message)];
  }
  return [toReason(path, codeOf(issue), issue.message)];
}

/** Codes that follow from the kind of the value whose limit was missed. */
const LIMITS = {
  too_small: { amount: "out_of_range", length: "too_short" },
  too_big: { amount: "out_of_range", length: "too_long" },
} as const;

function codeOf(issue: z.core.$ZodIssue): string {
  if (issue.code === "too_small" || issue.code === "too_big") {
    return LIMITS[issue.code][isAmount(issue.origin) ? "amount" : "length"];
  }
  if (issue.code === "invalid_value") return codeOfValue(issue);
  if (issue.code === "not_multiple_of") return "out_of_range";
  if (issue.code === "invalid_type" && isMissing(issue.input)) return "required";
  if (issue.code !== "custom") return "invalid";
  // A schema names its own code for a rule that Zod does not know.
  return z.object({ code: z.string() }).safeParse(issue.params).data?.code ?? "invalid";
}

function codeOfValue(issue: z.core.$ZodIssue): string {
  return isMissing(issue.input) ? "required" : "not_in_list";
}

/** A field that is left out and one with `null` mean the same. */
function isMissing(input: unknown): boolean {
  return input === undefined || input === null;
}

function isAmount(origin: string): boolean {
  return ["number", "int", "bigint", "date"].includes(origin);
}

function toReason(path: Path, code: string, message: string): Reason {
  return { field: path.map(String).join("."), code, message };
}
