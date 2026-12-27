import { pageDocumentSchema } from "@knit-arcade/contracts";
import type { Hono } from "hono";
import type { z } from "zod";

import type { ApiEnvironment } from "../../environment.ts";
import type { DefinitionKind } from "../administration/index.ts";
import { bannerSchema, promotionSchema } from "./check-document.ts";
import { deleteExpiredPreviews, type PreviewDependencies, storePreview } from "./previews.ts";
import { applyAnnouncement, applyPage, checkAddress } from "./publish.ts";
import { type ContentRoutesOptions, createContentRoutes } from "./routes.ts";
import type { Conditions } from "./select-content.ts";

const HOUR_MS = 60 * 60 * 1000;

interface Content {
  readonly routes: Hono<ApiEnvironment>;
  /** What the CMS can publish. */
  readonly kinds: readonly DefinitionKind[];
  /** Removes previews that expired, once an hour. */
  readonly start: () => void;
  readonly stop: () => void;
}

/** Banners, promo tiles and editorial pages: what is in force, who sees it, and previews of drafts. */
export function createContent(options: ContentRoutesOptions & PreviewDependencies): Content {
  const { database, clock, logger } = options;
  let timer: NodeJS.Timeout | undefined;
  const cleanUp = (): void => {
    deleteExpiredPreviews(database, clock()).catch((error: unknown) => {
      logger.warn({ err: error }, "expired previews were not removed");
    });
  };
  return {
    routes: createContentRoutes(options),
    kinds: createContentKinds(options),
    start: () => {
      timer = setInterval(cleanUp, HOUR_MS);
    },
    stop: () => clearInterval(timer),
  };
}

export function createContentKinds(dependencies: PreviewDependencies): readonly DefinitionKind[] {
  const { clock } = dependencies;
  const announcement = <Document extends Conditions>(
    kind: "banner" | "promotion",
    schema: z.ZodType<Document>,
  ): DefinitionKind<Document> => ({
    kind,
    schema,
    withdrawable: true,
    applyDefinition: (tx, definition) => applyAnnouncement(tx, { ...definition, kind }, clock()),
    createPreview: (tx, definition) => storePreview(tx, definition, { ...dependencies, kind }),
  });
  const page: DefinitionKind<z.infer<typeof pageDocumentSchema>> = {
    kind: "page",
    schema: pageDocumentSchema,
    withdrawable: true,
    applyDefinition: (tx, definition) => applyPage(tx, { ...definition, kind: "page" }, clock()),
    // A draft that could not be published is refused with the same reasons.
    createPreview: async (tx, definition) => {
      const reasons = await checkAddress(tx, definition.id, definition.document.slug);
      if (reasons.length > 0) return { status: "refused", reasons };
      return storePreview(tx, definition, { ...dependencies, kind: "page" });
    },
  };
  return [announcement("banner", bannerSchema), announcement("promotion", promotionSchema), page];
}
