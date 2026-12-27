"use client";

import { auditActionSchema, auditPageSchema } from "@knit-arcade/contracts";
import { useConfig } from "@payloadcms/ui";
import { z } from "zod";

import { CMS_AUDIT_ACTIONS } from "../audit/actions.ts";
import { read } from "../panel/post.ts";
import { showTime } from "../panel/time.tsx";
import { type Column, DAYS, type FilterValues, Listing, type Loaded, useLoad } from "./listing.tsx";
import { PAGES } from "./paths.ts";

const SOURCES = { platform: "In the platform", cms: "In the CMS" } as const;
type Source = keyof typeof SOURCES;

/** Who did what. Each half of the arcade keeps its own audit, in the transaction of what was done. */
export function AuditTables({ source }: { readonly source: Source }) {
  const { config } = useConfig();
  const address = config.routes.admin + PAGES.audit.path;
  return (
    <>
      <nav className="arcade__row" aria-label="Audits">
        {(["platform", "cms"] as const).map((each) => (
          <a
            key={each}
            href={`${address}?source=${each}`}
            aria-current={each === source ? "page" : undefined}
          >
            {SOURCES[each]}
          </a>
        ))}
      </nav>
      {source === "cms" ? <CmsAudit /> : <PlatformAudit />}
    </>
  );
}

interface Entry {
  readonly id: string;
  readonly at: string;
  readonly administrator: { readonly id: string | null; readonly name: string };
  readonly action: string;
  readonly target: { readonly type: string; readonly id: string | null };
  readonly reason: string | null;
  readonly result: string;
  readonly details: Readonly<Record<string, unknown>>;
}

const COLUMNS: readonly Column<Entry>[] = [
  { title: "Time", show: ({ at }) => showTime(at) },
  {
    title: "Administrator",
    show: ({ administrator: { id, name } }) => <Named name={name} id={id} />,
  },
  { title: "Action", show: ({ action }) => action },
  { title: "Target", show: ({ target: { type, id } }) => <Named name={type} id={id} /> },
  { title: "Reason", show: ({ reason }) => reason },
  { title: "Result", show: ({ result }) => result },
  { title: "Details", show: ({ details }) => describeDetails(details) },
];

/** The identifier is there to be copied into a filter. */
function Named({ name, id }: { readonly name: string; readonly id: string | null }) {
  return (
    <>
      {name} {id !== null && <small>{id}</small>}
    </>
  );
}

const describeDetails = (details: Entry["details"]) =>
  Object.entries(details)
    .map(([name, value]) => `${name}: ${typeof value === "string" ? value : JSON.stringify(value)}`)
    .join(", ");

const createFilters = (actions: readonly string[]) => [
  ...DAYS,
  { name: "administratorId", label: "Identifier of the administrator" },
  { name: "action", label: "Action", options: actions },
  { name: "targetId", label: "Identifier of the target" },
];

const platformSchema = auditPageSchema.transform(({ entries, next }) => ({
  entries: entries.map((entry): Entry =>
    entry.reasonErased === true
      ? Object.assign(entry, { reason: "Erased with the account of the player" })
      : entry,
  ),
  next,
}));

function PlatformAudit() {
  const load = useLoad("/api/platform/audit", platformSchema);
  return <AuditListing title={SOURCES.platform} actions={auditActionSchema.options} load={load} />;
}

function CmsAudit() {
  return <AuditListing title={SOURCES.cms} actions={CMS_AUDIT_ACTIONS} load={loadCmsAudit} />;
}

interface AuditListingProps {
  readonly title: string;
  readonly actions: readonly string[];
  readonly load: (values: FilterValues, cursor: string | null) => Promise<Loaded<Entry>>;
}

function AuditListing({ title, actions, load }: AuditListingProps) {
  return (
    <Listing
      title={title}
      filters={createFilters(actions)}
      load={load}
      keyOf={({ id }) => id}
      columns={COLUMNS}
      empty="There are no entries."
    />
  );
}

const cmsPageSchema = z.object({
  docs: z.array(
    z
      .object({
        id: z.string(),
        at: z.string(),
        administrator: z.string().nullish(),
        name: z.string().nullish(),
        action: z.string(),
        targetType: z.string(),
        targetId: z.string().nullish(),
        reason: z.string().nullish(),
        result: z.string(),
        details: z.record(z.string(), z.unknown()),
      })
      .transform(({ administrator, name, targetType, targetId, reason, ...entry }): Entry => ({
        ...entry,
        administrator: { id: administrator ?? null, name: name ?? "Nobody" },
        target: { type: targetType, id: targetId ?? null },
        reason: reason ?? null,
      })),
  ),
});

const PAGE_SIZE = 50;

/** Reads the collection of Payload. The cursor is the number of a page and the time of the first question. */
async function loadCmsAudit(values: FilterValues, cursor: string | null): Promise<Loaded<Entry>> {
  const [page = "1", until = new Date().toISOString()] = cursor?.split(" ") ?? [];
  const conditions = {
    "[at][less_than_equal]": until,
    "[at][greater_than_equal]": startOf(values["from"]),
    "[at][less_than]": startOf(values["to"], 1),
    "[administrator][equals]": values["administratorId"],
    "[action][equals]": values["action"],
    "[targetId][equals]": values["targetId"],
  };
  const query = new URLSearchParams({
    sort: "-at,id",
    depth: "0",
    limit: String(PAGE_SIZE),
    page,
  });
  for (const [condition, value] of Object.entries(conditions))
    if (value !== undefined && value !== "") query.set(`where${condition}`, value);

  const answer = await read(`/api/audit-entries?${query}`);
  if (answer.status === "failed") return { problem: answer.problem };
  const { docs: entries } = cmsPageSchema.parse(answer.body);
  const isFull = entries.length === PAGE_SIZE;
  return { entries, next: isFull ? `${Number(page) + 1} ${until}` : null };
}

/** The start of a day in UTC, or of one that follows it. */
function startOf(day: string | undefined, later = 0): string | undefined {
  if (day === undefined || day === "") return undefined;
  const start = new Date(`${day}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() + later);
  return start.toISOString();
}
