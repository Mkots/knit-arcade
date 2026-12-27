import type { ReactElement } from "react";

import { CloseSymbol } from "./symbols.tsx";

export interface Notice {
  readonly id: string;
  readonly text: string;
}

interface NoticeListProps {
  readonly notices: readonly Notice[];
  readonly closeLabel: string;
  readonly onClose: (id: string) => void;
}

/** The region is always there, because assistive technology only announces changes of a region that it knows. */
// [impl:app-shell/fr-011#1]
export function NoticeList({ notices, closeLabel, onClose }: NoticeListProps): ReactElement {
  return (
    // Without `aria-atomic`, each new notice would repeat all the others.
    <output
      aria-atomic="false"
      className="mx-auto flex w-full max-w-xl flex-col gap-2 px-4 not-empty:pb-2"
    >
      {notices.map(({ id, text }) => (
        <span
          key={id}
          className="bg-linen border-seam rounded-patch shadow-patch animate-appear flex items-center gap-2 border py-1 pr-1 pl-4"
        >
          <span className="min-w-0 flex-1 wrap-anywhere">{text}</span>
          <button
            type="button"
            aria-label={closeLabel}
            onClick={() => onClose(id)}
            className="rounded-patch hover:bg-wool flex size-11 shrink-0 items-center justify-center"
          >
            <CloseSymbol />
          </button>
        </span>
      ))}
    </output>
  );
}
