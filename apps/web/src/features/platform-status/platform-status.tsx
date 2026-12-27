import { readinessSchema } from "@knit-arcade/contracts";
import { queryOptions, useQuery } from "@tanstack/react-query";
import type { ReactElement } from "react";

import { pageTexts } from "../../texts/shell.ts";
import { useTexts } from "../language/texts.ts";

const REFRESH_MS = 15_000;
const TIMEOUT_MS = 5000;

function readinessQuery(apiUrl: string) {
  return queryOptions({
    queryKey: ["readiness", apiUrl],
    queryFn: async ({ signal }) => {
      // The answer 503 has a valid body, too.
      const response = await fetch(new URL("/health/ready", apiUrl), {
        signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
      });
      return readinessSchema.parse(await response.json());
    },
    refetchInterval: REFRESH_MS,
    retry: false,
  });
}

/** Tells the visitor whether the platform can do its work. */
export function PlatformStatus({ apiUrl }: { readonly apiUrl: string }): ReactElement {
  const texts = useTexts(pageTexts);
  const { data, isPending, isError } = useQuery(readinessQuery(apiUrl));
  if (isPending) return <StatusText>{texts.statusPending}</StatusText>;
  // After a failed refresh, `data` still has the last good answer.
  if (!isError && data.status === "ready") {
    return <StatusText className="text-moss">{texts.statusReady}</StatusText>;
  }
  return <StatusText className="text-berry-deep">{texts.statusUnavailable}</StatusText>;
}

function StatusText({
  className = "",
  children,
}: {
  readonly className?: string;
  readonly children: string;
}): ReactElement {
  return <output className={`font-bold ${className}`}>{children}</output>;
}
