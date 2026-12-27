import type { Site } from "@knit-arcade/contracts";
import { useMatch } from "@tanstack/react-router";

/** What the operator says on every page. Nothing if it could not be read, which no page has to mention. */
export function useSite(): Pick<Site, "notice" | "contactAddress"> | undefined {
  return useMatch({
    from: "__root__",
    // The page for errors is also shown without the content of the frame.
    select: ({ loaderData }) => loaderData?.site,
  });
}
