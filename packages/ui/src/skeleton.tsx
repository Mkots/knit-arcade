import type { ReactElement } from "react";

/** Stands for the lines of a text that is still on its way. */
export function Skeleton({ lines }: { readonly lines: number }): ReactElement {
  return (
    <div aria-hidden="true" className="animate-appear flex flex-col gap-3">
      {Array.from({ length: lines }, (_, line) => (
        <div key={line} className="bg-seam/40 rounded-mark h-4 last:w-2/3" />
      ))}
    </div>
  );
}
