"use client";

import { useSyncExternalStore } from "react";

interface FieldReason {
  /** The path in the document, such as `notice.en`. */
  readonly field: string;
  readonly message: string;
}

const NONE: readonly FieldReason[] = [];
const listeners = new Set<() => void>();
let current = NONE;

/** The reasons of the latest refusal. Payload removes errors of its own with the next change of any field. */
export function setFieldReasons(reasons: readonly FieldReason[] = NONE): void {
  current = reasons;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Stands below a field and shows what the platform refused about it. */
export function FieldReasons({ name }: { readonly name: string }) {
  const reasons = useSyncExternalStore(
    subscribe,
    () => current,
    () => NONE,
  );
  const own = reasons.filter(({ field }) => field === name || field.startsWith(`${name}.`));
  if (own.length === 0) return null;
  return (
    <ul aria-label={`Refused: ${name}`}>
      {own.map(({ field, message }) => (
        <li key={`${field} ${message}`}>{message}</li>
      ))}
    </ul>
  );
}
