import type { Currency, WalletEntry } from "@knit-arcade/contracts";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type ReactElement, useEffect, useRef } from "react";

import { kindTexts, otherKindTexts, walletTexts } from "../../texts/wallet.ts";
import { ActionButton } from "../app-shell/action-button.tsx";
import { LoadedSection } from "../app-shell/section.tsx";
import { Instant } from "../language/instant.tsx";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeAmount } from "./amounts.ts";
import { historyQuery } from "./wallet-query.ts";

const LINES = 12;

export function History({ currency }: { readonly currency: Currency | undefined }): ReactElement {
  const texts = useTexts(walletTexts);
  const query = useInfiniteQuery(historyQuery({ currency, language: useLanguage() }));
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = query;
  return (
    <LoadedSection
      title={texts.history}
      query={query}
      lines={LINES}
      isEmpty={({ pages }) => pages.every(({ items }) => items.length === 0)}
      empty={{ text: texts.emptyHistory }}
      controls={<Filter />}
    >
      {({ pages }) => (
        <Entries
          entries={pages.flatMap(({ items }) => items)}
          hasMore={hasNextPage}
          isLoading={isFetchingNextPage}
          hasFailed={isFetchNextPageError}
          onMore={() => void fetchNextPage()}
        />
      )}
    </LoadedSection>
  );
}

function Filter(): ReactElement {
  const texts = useTexts(walletTexts);
  const choices = [
    { text: texts.all, search: {} },
    { text: texts.beads, search: { currency: "beads" as const } },
    { text: texts.stitches, search: { currency: "stitches" as const } },
  ];
  return (
    <nav aria-label={texts.filter}>
      <ul className="flex flex-wrap gap-2">
        {choices.map(({ text, search }) => (
          <li key={text}>
            <Link
              to="/wallet"
              search={search}
              activeOptions={{ exact: true, includeSearch: true }}
              className="rounded-patch border-seam aria-[current=page]:border-berry aria-[current=page]:text-berry flex min-h-11 items-center border px-4 aria-[current=page]:border-2 aria-[current=page]:font-bold"
            >
              {text}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

interface EntriesProps {
  readonly entries: readonly WalletEntry[];
  readonly hasMore: boolean;
  readonly isLoading: boolean;
  readonly hasFailed: boolean;
  readonly onMore: () => void;
}

function Entries({ entries, hasMore, isLoading, hasFailed, onMore }: EntriesProps): ReactElement {
  const texts = useTexts(walletTexts);
  const list = useRef<HTMLOListElement>(null);
  /** The place of the first entry that was asked for. It gets the focus, because the button may be gone then. */
  const nextIndex = useRef<number>(undefined);
  useEffect(() => {
    const index = nextIndex.current;
    if (index === undefined || entries.length <= index) return;
    nextIndex.current = undefined;
    const entry = list.current?.children[index];
    if (entry instanceof HTMLElement) entry.focus();
  }, [entries.length]);
  return (
    <div className="flex flex-col items-start gap-4">
      <ol ref={list} className="w-full">
        {entries.map((entry) => (
          <Entry key={entry.id} entry={entry} />
        ))}
      </ol>
      {hasFailed && <p role="alert">{texts.moreFailed}</p>}
      {hasMore && (
        <ActionButton
          {...(isLoading && { "aria-disabled": true })}
          onClick={() => {
            if (isLoading) return;
            nextIndex.current = entries.length;
            onMore();
          }}
        >
          {texts.more}
        </ActionButton>
      )}
    </div>
  );
}

// `impl:wallet/fr-014` belongs here, as soon as the games have names. See tasks.md.
function Entry({ entry }: { readonly entry: WalletEntry }): ReactElement {
  const kinds: Readonly<Record<string, string>> = useTexts(kindTexts);
  const { other } = useTexts(otherKindTexts);
  const { kind, createdAt, amounts, subject } = entry;
  return (
    <li
      tabIndex={-1}
      className="border-seam flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-dashed py-3"
    >
      <div className="min-w-0">
        <p className="font-bold">{(Object.hasOwn(kinds, kind) && kinds[kind]) || other}</p>
        {subject !== null && subject.name !== null && <p>{subject.name}</p>}
        <p className="text-bark text-sm">
          <Instant value={createdAt} />
        </p>
      </div>
      <div className="flex flex-col gap-1 text-right">
        {amounts.map((amount) => (
          <Amount key={amount.currency} {...amount} />
        ))}
      </div>
    </li>
  );
}

/** The sign and the words carry the meaning. The color only repeats them. */
function Amount({ currency, amount, balanceAfter }: WalletEntry["amounts"][number]): ReactElement {
  const texts = useTexts(walletTexts);
  const language = useLanguage();
  const isGain = amount > 0;
  const size = describeAmount(Math.abs(amount), currency, language);
  return (
    <div>
      <p className={`font-bold tabular-nums ${isGain ? "text-moss" : "text-ember"}`}>
        <span aria-hidden="true">
          {isGain ? "+" : "−"}
          {size}
        </span>
        <span className="sr-only">{isGain ? texts.received(size) : texts.given(size)}</span>
      </p>
      <p className="text-bark text-sm tabular-nums">
        {texts.balanceAfter(describeAmount(balanceAfter, currency, language))}
      </p>
    </div>
  );
}
