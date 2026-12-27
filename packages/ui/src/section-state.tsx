import type { ReactElement, ReactNode } from "react";

import { Mascot, type Mood } from "./mascot.tsx";

interface SectionStateProps {
  readonly mood: Mood;
  /** What happened, or what is missing. */
  readonly text: string;
  /** Further facts, and what the visitor can do. */
  readonly children?: ReactNode;
}

/** What a section shows in place of its content. */
export function SectionState({ mood, text, children }: SectionStateProps): ReactElement {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Mascot mood={mood} />
      <div className="flex min-w-0 flex-1 basis-48 flex-col items-start gap-3">
        <p>{text}</p>
        {children}
      </div>
    </div>
  );
}
