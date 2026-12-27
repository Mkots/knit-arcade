import { useHydrated } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { instantTexts } from "../../texts/instant.ts";
import { formatsFor } from "./formats.ts";
import { useLanguage, useTexts } from "./texts.ts";

interface InstantProps {
  /** In RFC 3339. */
  readonly value: string;
  /** The end of a day, a week, a season or a tournament, which is decided in UTC. */
  readonly isEnd?: boolean;
}

/** An instant in the time zone of the visitor. The server does not know that zone, so the page starts with UTC. */
export function Instant({ value, isEnd = false }: InstantProps): ReactElement {
  const isLocal = useHydrated();
  const texts = useTexts(instantTexts);
  const { instant } = formatsFor(useLanguage());
  const date = new Date(value);
  const utc = instant(date, "UTC");
  const local = isEnd ? texts.both(instant(date), utc) : texts.local(instant(date));
  return (
    // Node.js and a browser may write the same time with different spaces.
    <time dateTime={value} suppressHydrationWarning>
      {isLocal ? local : texts.utc(utc)}
    </time>
  );
}
