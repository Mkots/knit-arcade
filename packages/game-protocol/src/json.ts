const encoder = new TextEncoder();

/**
 * The size of a value as JSON in UTF-8, or undefined if JSON cannot represent it.
 * A window can also send dates, maps or a value that contains itself, and JSON would change or refuse them.
 */
export function measureJson(value: unknown): number | undefined {
  try {
    // Fails for a value that contains itself or is too deep, and so protects the search after it.
    const text = JSON.stringify(value);
    return isJson(value) ? encoder.encode(text).length : undefined;
  } catch {
    return undefined;
  }
}

function isJson(value: unknown): boolean {
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return Array.from<unknown>(value).every(isJson);
  // A field without a value does not exist in JSON, so nothing is lost.
  return (
    isPlainObject(value) &&
    Object.values(value).every((field) => field === undefined || isJson(field))
  );
}

/** An object as JSON has it. Every other kind of object has another prototype or a name of its own. */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Object.prototype.toString.call(value) === "[object Object]" && isBare(value);
}

function isBare(value: unknown): boolean {
  const prototype: unknown = Object.getPrototypeOf(value);
  // An object from another window has a prototype of that window, which has none itself.
  return prototype === null || Object.getPrototypeOf(prototype) === null;
}
