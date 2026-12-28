import { fileURLToPath } from "node:url";

import { LOCALES } from "@knit-arcade/contracts";
import { postgresAdapter, sql } from "@payloadcms/db-postgres";
import { uniqueIndex } from "@payloadcms/db-postgres/drizzle/pg-core";
import { s3Storage } from "@payloadcms/storage-s3";
import { sharpTransformer } from "@payloadcms/transformer-sharp";
import { buildConfig, type SanitizedConfig } from "payload";
import sharp from "sharp";

import { createAccessTokens } from "./access-tokens/collection.ts";
import { ADMINISTRATORS, createAdministrators } from "./administrators/administrators.ts";
import { createRoles } from "./administrators/roles.ts";
import { PASSWORD_ITERATIONS } from "./administrators/sign-in.ts";
import { auditEntries } from "./audit/collection.ts";
import { createDocumentCollection } from "./documents/collection.ts";
import { createKindEndpoints } from "./documents/describe-kinds.ts";
import type { DocumentKind } from "./documents/kind.ts";
import { achievements } from "./documents/kinds/achievements.ts";
import { banners } from "./documents/kinds/banners.ts";
import { calendars } from "./documents/kinds/calendars.ts";
import { gameCategories } from "./documents/kinds/game-categories.ts";
import { games } from "./documents/kinds/games.ts";
import { items } from "./documents/kinds/items.ts";
import { levelTracks } from "./documents/kinds/level-tracks.ts";
import { pages } from "./documents/kinds/pages.ts";
import { promotions } from "./documents/kinds/promotions.ts";
import { questTemplates } from "./documents/kinds/quest-templates.ts";
import { seasons } from "./documents/kinds/seasons.ts";
import { settings } from "./documents/kinds/settings.ts";
import { tournaments } from "./documents/kinds/tournaments.ts";
import { reportFailure } from "./error-reports.ts";
import { createPictures, MAX_PICTURE_BYTES, SMALL_PICTURE } from "./pictures/collection.ts";
import { createPlatformClient } from "./platform/client.ts";
import { createPlatformEndpoints } from "./platform/endpoints.ts";
import { publications } from "./publications/collection.ts";
import type { Delivery } from "./publications/deliver.ts";
import type { CmsSettings } from "./settings.ts";
import { views } from "./views/paths.ts";

/** Every kind whose document exists. A feature adds its own here. */
export const documentKinds: readonly DocumentKind[] = [
  games,
  gameCategories,
  items,
  achievements,
  banners,
  promotions,
  pages,
  seasons,
  levelTracks,
  calendars,
  tournaments,
  questTemplates,
  settings,
];

export interface CmsOptions {
  readonly settings: CmsSettings;
  readonly delivery: Delivery;
  readonly kinds: readonly DocumentKind[];
  /** Creates the tables of these kinds without a migration. Only for tests with kinds of their own. */
  readonly push?: boolean;
}

const directory = fileURLToPath(new URL(".", import.meta.url));

export function createDelivery({ platform }: CmsSettings, clock: () => Date): Delivery {
  return { clock, platform: createPlatformClient({ ...platform, clock }) };
}

export async function createConfig(options: CmsOptions): Promise<SanitizedConfig> {
  const { settings: values, delivery, kinds, push = false } = options;
  return buildConfig({
    admin: {
      user: ADMINISTRATORS,
      avatar: "default",
      importMap: { baseDir: directory, importMapFile: `${directory}routes/_payload/importMap.js` },
      meta: { titleSuffix: " - Knit Arcade" },
      components: { afterNavLinks: ["/views/navigation.tsx#Navigation"], views },
    },
    collections: [
      ...kinds.map((kind) => createDocumentCollection(kind, delivery)),
      createPictures({ clock: delivery.clock, mediaUrl: values.mediaUrl }),
      publications,
      createAdministrators({
        clock: delivery.clock,
        origin: values.origin,
        kinds: kinds.map(({ slug }) => slug),
      }),
      createAccessTokens(delivery.clock),
      createRoles(delivery.clock),
      auditEntries,
    ],
    endpoints: [...createPlatformEndpoints(delivery), ...createKindEndpoints(kinds)],
    auth: { passwordHashIterations: PASSWORD_ITERATIONS },
    hooks: { afterError: [({ error }) => reportFailure(error)] },
    cors: [],
    // A request with the cookie of the sign-in has to come from a page of the CMS.
    csrf: [values.origin],
    graphQL: { disable: true },
    llmInstructions: false,
    telemetry: false,
    secret: values.secret,
    logger: { options: { level: values.logLevel } },
    localization: { locales: [...LOCALES], defaultLocale: LOCALES[0] },
    typescript: { autoGenerate: false },
    upload: {
      abortOnLimit: true,
      // The parser counts a file as too large when it reaches the limit, and not when it exceeds it.
      limits: { fileSize: MAX_PICTURE_BYTES + 1 },
      responseOnLimit: "A picture has at most 5 MB",
      transformers: [
        sharpTransformer({ sharp, collections: { pictures: { variants: [SMALL_PICTURE] } } }),
      ],
    },
    db: postgresAdapter({
      // Idle connections do not keep a process alive whose server has stopped.
      pool: { connectionString: values.databaseUrl, allowExitOnIdle: true },
      schemaName: "cms",
      idType: "uuid",
      allowIDOnCreate: true,
      push,
      disableCreateDatabase: true,
      migrationDir: `${directory}migrations`,
      afterSchemaInit: [
        ({ schema, extendTable }) => {
          const table = schema.tables["publications"];
          if (table === undefined) throw new Error("The table of publications is missing");
          extendTable({
            table,
            // The platform decides about one version of a document after the other.
            extraConfig: (columns) => ({
              publications_sending_idx: uniqueIndex("publications_sending_idx")
                .on(columns["kind"], columns["documentId"])
                .where(sql`${columns["state"]} = 'sending'`),
            }),
          });
          return schema;
        },
      ],
    }),
    storage: [
      s3Storage({
        bucket: values.storage.bucket,
        collections: { pictures: { prefix: "public/cms" } },
        config: {
          endpoint: values.storage.endpoint,
          region: "us-east-1",
          forcePathStyle: true,
          credentials: {
            accessKeyId: values.storage.accessKey,
            secretAccessKey: values.storage.secretKey,
          },
        },
      }),
    ],
  });
}
