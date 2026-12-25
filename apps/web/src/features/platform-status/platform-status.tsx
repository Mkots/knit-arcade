import { readinessSchema } from "@knit-arcade/contracts";
import { queryOptions, useQuery } from "@tanstack/react-query";
import type { ReactElement } from "react";

const REFRESH_MS = 15_000;

function readinessQuery(apiUrl: string) {
  return queryOptions({
    queryKey: ["readiness", apiUrl],
    queryFn: async ({ signal }) => {
      // The answer 503 has a valid body, too.
      const response = await fetch(new URL("/health/ready", apiUrl), { signal });
      return readinessSchema.parse(await response.json());
    },
    refetchInterval: REFRESH_MS,
    retry: false,
  });
}

/** Tells the visitor whether the platform can do its work. */
export function PlatformStatus({ apiUrl }: { readonly apiUrl: string }): ReactElement {
  const { data, isPending } = useQuery(readinessQuery(apiUrl));
  if (isPending) return <StatusText>Checking the workshop…</StatusText>;
  if (data?.status === "ready") {
    return <StatusText className="text-moss">The workshop is open</StatusText>;
  }
  return <StatusText className="text-berry-deep">The workshop is closed right now</StatusText>;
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
