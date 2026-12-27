import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

/** Reads values again when the browser brings the page back from its memory, where they became old. */
export function useRefreshOnReturn(refresh: (client: QueryClient) => Promise<void>): void {
  const client = useQueryClient();
  useEffect(() => {
    const refreshOld = ({ persisted }: PageTransitionEvent): void => {
      if (persisted) void refresh(client);
    };
    addEventListener("pageshow", refreshOld);
    return () => removeEventListener("pageshow", refreshOld);
  }, [client, refresh]);
}
