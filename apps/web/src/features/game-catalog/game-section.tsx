import type { ComponentProps, ReactElement } from "react";
import type { z } from "zod";

import { readAnswer } from "../app-shell/failure.ts";
import { Section } from "../app-shell/section.tsx";
import { useLanguage } from "../language/texts.ts";

interface GameSectionProps<Answer> extends Omit<
  ComponentProps<typeof Section<Answer>>,
  "load" | "queryKey"
> {
  /** Below `/v1`, without the language. */
  readonly path: `/${string}`;
  readonly question?: Readonly<Record<string, string>>;
  readonly schema: z.ZodType<Answer>;
}

/** A part of the page of a game with a request of its own, for which nothing else on the page waits. */
// [impl:game-catalog/fr-016#1]
export function GameSection<Answer>({
  path,
  question,
  schema,
  ...section
}: GameSectionProps<Answer>): ReactElement {
  const query = new URLSearchParams({ ...question, locale: useLanguage() });
  const address = `/api/v1${path}?${query}`;
  return (
    <Section
      {...section}
      queryKey={["game-section", address]}
      load={async (signal) => readAnswer(await fetch(address, { signal }), schema)}
    />
  );
}
