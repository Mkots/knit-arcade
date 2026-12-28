"use client";

import { Button } from "@payloadcms/ui";
import { type FormEvent, type ReactNode, useCallback, useEffect, useId, useState } from "react";
import type { z } from "zod";

import { readInput } from "../panel/form.ts";
import { read } from "../panel/post.ts";

export type FilterValues = Readonly<Record<string, string>>;

interface Filter {
  readonly name: string;
  readonly label: string;
  readonly type?: "date";
  /** Everything that can be chosen. Without it, the value is typed. */
  readonly options?: readonly string[];
}

export interface Column<Entry> {
  readonly title: string;
  readonly show: (entry: Entry) => ReactNode;
}

interface Page<Entry> {
  readonly entries: readonly Entry[];
  /** Where the next page starts, or `null` after the last one. */
  readonly next: string | null;
}

export type Loaded<Entry> = Page<Entry> | { readonly problem: string };

interface ListingProps<Entry> {
  readonly title: string;
  readonly filters: readonly Filter[];
  readonly initialValues?: FilterValues;
  /** Has to be the same function in every rendering. */
  readonly load: (values: FilterValues, cursor: string | null) => Promise<Loaded<Entry>>;
  readonly keyOf: (entry: Entry) => string;
  readonly columns: readonly Column<Entry>[];
  readonly empty: string;
}

export const DAYS: readonly Filter[] = [
  { name: "from", label: "From day (UTC)", type: "date" },
  { name: "to", label: "To day (UTC)", type: "date" },
];

/** A table of what happened, the newest first, with filters and older pages. Nothing in it can be changed. */
export function Listing<Entry>(props: ListingProps<Entry>) {
  const { title, filters, initialValues = {}, load, keyOf, columns, empty } = props;
  const heading = useId();
  const { page, problem, isLoading, open, openNext, repeat } = usePages(load, initialValues);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    open(Object.fromEntries(filters.map(({ name }) => [name, readInput(form, name)])));
  };

  return (
    <section aria-labelledby={heading}>
      <h2 id={heading}>{title}</h2>
      <form className="arcade__row" onSubmit={submit} aria-label={`Filter: ${title}`}>
        {filters.map((filter) => (
          <FilterInput
            key={filter.name}
            filter={filter}
            initialValue={initialValues[filter.name] ?? ""}
          />
        ))}
        <Button buttonStyle="secondary" type="submit" disabled={isLoading}>
          Filter
        </Button>
      </form>
      {page !== undefined && page.entries.length > 0 && (
        <Table title={title} entries={page.entries} keyOf={keyOf} columns={columns} />
      )}
      <output>{describeState({ page, isLoading, problem, empty })}</output>
      {problem !== undefined && (
        <div role="alert">
          <p>{problem}</p>
          <Button buttonStyle="secondary" onClick={repeat}>
            Ask again
          </Button>
        </div>
      )}
      {problem === undefined && typeof page?.next === "string" && (
        <Button buttonStyle="secondary" disabled={isLoading} onClick={openNext}>
          Load older entries
        </Button>
      )}
    </section>
  );
}

interface TableProps<Entry> {
  readonly title: string;
  readonly entries: readonly Entry[];
  readonly keyOf: (entry: Entry) => string;
  readonly columns: readonly Column<Entry>[];
}

export function Table<Entry>({ title, entries, keyOf, columns }: TableProps<Entry>) {
  return (
    // The keyboard has to reach what is outside of the screen.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <section className="table" aria-label={`Table: ${title}`} tabIndex={0}>
      <table>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.title} scope="col">
                {column.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={keyOf(entry)}>
              {columns.map((column) => (
                <td key={column.title}>{column.show(entry)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

interface State {
  readonly page: Page<unknown> | undefined;
  readonly isLoading: boolean;
  readonly problem: string | undefined;
  readonly empty: string;
}

function describeState({ page, isLoading, problem, empty }: State): string {
  if (isLoading) return "Loading";
  if (problem !== undefined || page === undefined) return "";
  if (page.entries.length === 0) return empty;
  return `${page.entries.length} entries${page.next === null ? ", these are all" : ""}`;
}

function FilterInput({ filter, initialValue }: { filter: Filter; initialValue: string }) {
  const { name, label, type = "text", options } = filter;
  return (
    <label>
      {label}
      {options === undefined ? (
        <input name={name} type={type} defaultValue={initialValue} autoComplete="off" />
      ) : (
        <select name={name} defaultValue={initialValue}>
          <option value="">All</option>
          {options.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      )}
    </label>
  );
}

/** What was asked last. A repetition is a new object, so that it is asked again. */
interface Question {
  readonly values: FilterValues;
  readonly cursor: string | null;
}

function usePages<Entry>(load: ListingProps<Entry>["load"], initialValues: FilterValues) {
  const [question, setQuestion] = useState<Question>({ values: initialValues, cursor: null });
  const [answered, setAnswered] = useState<Question>();
  const [page, setPage] = useState<Page<Entry>>();
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    let isCurrent = true;
    const ask = async () => {
      const loaded = await load(question.values, question.cursor);
      if (!isCurrent) return;
      setAnswered(question);
      if ("problem" in loaded) {
        setProblem(loaded.problem);
        return;
      }
      setPage((before) => ({
        entries: [...(question.cursor === null ? [] : (before?.entries ?? [])), ...loaded.entries],
        next: loaded.next,
      }));
    };
    void ask();
    return () => {
      isCurrent = false;
    };
  }, [load, question]);

  const start = (next: Question) => {
    // Nothing old may look like the answer to a new question.
    if (next.cursor === null) setPage(undefined);
    setProblem(undefined);
    setQuestion(next);
  };
  return {
    page,
    problem,
    isLoading: answered !== question,
    open: (values: FilterValues) => start({ values, cursor: null }),
    openNext: () => start({ ...question, cursor: page?.next ?? null }),
    repeat: () => start({ ...question }),
  };
}

/** Loads pages from an address of the CMS that answers with `entries` and `next`. */
export function useLoad<Entry>(address: string, schema: z.ZodType<Page<Entry>>) {
  return useCallback(
    async (values: FilterValues, cursor: string | null) =>
      loadPage(address, schema, { ...values, cursor: cursor ?? "" }),
    [address, schema],
  );
}

async function loadPage<Entry>(
  address: string,
  schema: z.ZodType<Page<Entry>>,
  values: FilterValues,
): Promise<Loaded<Entry>> {
  const query = new URLSearchParams(Object.entries(values).filter(([, value]) => value !== ""));
  const answer = await read(`${address}?${query}`);
  return answer.status === "failed" ? { problem: answer.problem } : schema.parse(answer.body);
}
