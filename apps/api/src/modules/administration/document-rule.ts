import type { z } from "zod";

interface Broken {
  readonly path: readonly string[];
  readonly code: string;
  readonly message: string;
}

interface RuleOptions {
  readonly path: string[];
  readonly error: string;
  readonly params: { readonly code: string };
  readonly when: () => boolean;
}

/**
 * A rule about some fields of a document. It is checked as soon as these have their form, whatever is wrong with the others, so that
 * no reason hides another one.
 */
export const documentRule = <Part>(
  part: z.ZodType<Part>,
  holds: (value: Part) => boolean,
  { path, code, message }: Broken,
): [check: (document: unknown) => boolean, options: RuleOptions] => [
  (document) => {
    const { success, data } = part.safeParse(document);
    return !success || holds(data);
  },
  { path: [...path], error: message, params: { code }, when: () => true },
];
