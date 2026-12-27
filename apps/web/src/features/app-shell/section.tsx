import { Button, SectionState, Skeleton } from "@knit-arcade/ui";
import { type QueryKey, useQuery, type UseQueryResult } from "@tanstack/react-query";
import { type ReactElement, type ReactNode, useEffect, useId, useState } from "react";

import { failureTexts, sectionTexts } from "../../texts/errors.ts";
import { reportWarning } from "../error-reports/browser.ts";
import { useTexts } from "../language/texts.ts";
import { Contact } from "./contact.tsx";
import { describeFailure, type Failure } from "./failure.ts";

const PLACEHOLDER_AFTER_MS = 200;
const LIMIT_MS = 10_000;

interface SectionFrame<T> {
  readonly title: string;
  /** The size of the content, in lines of text. */
  readonly lines: number;
  readonly children: (content: T) => ReactNode;
}

interface EmptyState<T> {
  readonly isEmpty: (content: T) => boolean;
  /** What is missing, and the next step if there is one. A section that nobody misses is left out. */
  readonly empty: { readonly text: string; readonly step?: ReactNode } | "left_out";
}

/** Content that is never empty leaves out both parts of `EmptyState`. */
interface SectionProps<T> extends SectionFrame<T>, Partial<EmptyState<T>> {
  readonly queryKey: QueryKey;
  /** Has to pass the signal on to its request, and throws what `describeFailure` understands. */
  readonly load: (signal: AbortSignal) => Promise<T>;
  /** Milliseconds after which it loads again by itself, while somebody looks at the page. */
  readonly refreshEvery?: number;
}

type LoadedSectionProps<T> = Omit<SectionFrame<T>, "title"> &
  Partial<EmptyState<T>> & {
    /** Without it, only the content is shown, for a place that has its heading already. */
    readonly title?: string;
    readonly query: Pick<UseQueryResult<T>, "data" | "error" | "isFetching"> & {
      readonly refetch: () => Promise<unknown>;
    };
    /** Stays visible in every state, such as a filter. */
    readonly controls?: ReactNode;
    /** After a failure, content that was loaded before is not shown any more, because it may be wrong by now. */
    readonly hidesOutdated?: boolean;
  };

/** A part of a page that loads its own content. Whatever happens to it, the other parts keep working. */
// [impl:app-shell/fr-012#1]
export function Section<T>({
  queryKey,
  load,
  refreshEvery,
  ...props
}: SectionProps<T>): ReactElement | null {
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => loadInTime(load, signal),
    // The limit counts for both attempts together.
    retry: false,
    refetchInterval: refreshEvery ?? false,
  });
  return <LoadedSection query={query} {...props} />;
}

/** The same for a query that other parts of the page share, or that has several pages. It has to load with `loadInTime`. */
export function LoadedSection<T>({
  title,
  query,
  lines,
  isEmpty,
  empty,
  controls,
  hidesOutdated = false,
  children,
}: LoadedSectionProps<T>): ReactElement | null {
  const headingId = useId();
  const { error, isFetching, refetch } = query;
  const data = hidesOutdated && error !== null ? undefined : query.data;
  // While it loads again, an older failure is over.
  const isWaiting = data === undefined && (error === null || isFetching);

  let content: ReactNode;
  if (isWaiting) content = <Waiting lines={lines} />;
  else if (data === undefined) {
    content = <Failed failure={describeFailure(error)} onRetry={() => void refetch()} />;
  } else if (empty !== undefined && isEmpty?.(data) === true) {
    if (empty === "left_out") return null;
    content = (
      <SectionState mood="sleeping" text={empty.text}>
        {empty.step}
      </SectionState>
    );
  } else content = children(data);

  if (title === undefined) return <>{content}</>;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <h2 id={headingId} className="text-xl font-bold">
        {title}
      </h2>
      {controls}
      {content}
    </section>
  );
}

/** Ends the request after 10 seconds. Until then, an unavailable service gets a second chance. */
export async function loadInTime<T>(
  load: (signal: AbortSignal) => Promise<T>,
  cancelled: AbortSignal,
): Promise<T> {
  const limit = new AbortController();
  const timer = setTimeout(() => limit.abort(), LIMIT_MS);
  const signal = AbortSignal.any([cancelled, limit.signal]);
  try {
    return await load(signal).catch(async (error: unknown) => {
      if (signal.aborted || describeFailure(error).kind !== "unavailable") throw error;
      return load(signal);
    });
  } finally {
    clearTimeout(timer);
  }
}

/** Nothing for a moment, so that a fast answer does not flash, and then a placeholder. Both have about the size of the content. */
function Waiting({ lines }: { readonly lines: number }): ReactElement {
  const texts = useTexts(sectionTexts);
  const [isLong, setIsLong] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsLong(true), PLACEHOLDER_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div aria-busy={isLong} style={{ minHeight: `max(6rem, ${lines * 1.75}rem)` }}>
      {isLong && (
        <SectionState mood="thinking" text={texts.loading}>
          <div className="w-full">
            <Skeleton lines={lines} />
          </div>
        </SectionState>
      )}
    </div>
  );
}

function Failed({
  failure,
  onRetry,
}: {
  readonly failure: Failure;
  readonly onRetry: () => void;
}): ReactElement {
  const texts = useTexts(sectionTexts);
  const failures = useTexts(failureTexts);
  const { kind, code } = failure;
  useEffect(() => {
    if (kind === "unknown") reportOnce(code);
  }, [kind, code]);
  return (
    <SectionState
      mood={kind === "closed" ? "sleeping" : "sad"}
      text={failure.kind === "unknown" ? texts.unknown : failures[failure.code]}
    >
      {failure.kind === "unknown" && failure.requestId !== undefined && (
        <p className="text-bark text-sm wrap-anywhere">{texts.requestId(failure.requestId)}</p>
      )}
      {kind === "unknown" && <Contact />}
      <Button onClick={onRetry}>{texts.retry}</Button>
    </SectionState>
  );
}

const reported = new Set<string | undefined>();

/** A code without words is a gap in the catalog of texts. */
function reportOnce(code: string | undefined): void {
  if (reported.has(code)) return;
  reported.add(code);
  reportWarning(`A failure without words: ${code ?? "no code"}`);
}
