import { type Key, type ReactElement, type ReactNode, useEffect, useRef } from "react";

import { listTexts } from "../../texts/errors.ts";
import { useTexts } from "../language/texts.ts";
import { ActionButton } from "./action-button.tsx";

interface PagedListProps<Item> {
  readonly items: readonly Item[];
  readonly keyOf: (item: Item) => Key;
  readonly query: {
    readonly hasNextPage: boolean;
    readonly isFetchingNextPage: boolean;
    readonly isFetchNextPageError: boolean;
    readonly fetchNextPage: () => Promise<unknown>;
  };
  readonly children: (item: Item) => ReactNode;
}

/** The entries of all pages that were loaded, and a button for the next one. */
export function PagedList<Item>({
  items,
  keyOf,
  query: { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage },
  children,
}: PagedListProps<Item>): ReactElement {
  const texts = useTexts(listTexts);
  const list = useRef<HTMLOListElement>(null);
  /** The place of the first entry that was asked for. It gets the focus, because the button may be gone then. */
  const nextIndex = useRef<number>(undefined);
  useEffect(() => {
    const index = nextIndex.current;
    if (index === undefined || items.length <= index) return;
    nextIndex.current = undefined;
    const entry = list.current?.children[index];
    if (entry instanceof HTMLElement) entry.focus();
  }, [items.length]);
  return (
    <div className="flex flex-col items-start gap-4">
      <ol ref={list} className="w-full">
        {items.map((item) => (
          <li
            key={keyOf(item)}
            tabIndex={-1}
            className="border-seam flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-dashed py-3"
          >
            {children(item)}
          </li>
        ))}
      </ol>
      {isFetchNextPageError && <p role="alert">{texts.moreFailed}</p>}
      {hasNextPage && (
        <ActionButton
          {...(isFetchingNextPage && { "aria-disabled": true })}
          onClick={() => {
            if (isFetchingNextPage) return;
            nextIndex.current = items.length;
            void fetchNextPage();
          }}
        >
          {texts.more}
        </ActionButton>
      )}
    </div>
  );
}
