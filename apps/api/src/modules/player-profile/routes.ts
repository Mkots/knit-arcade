import {
  type Appearance,
  appearanceSchema,
  type ItemType,
  itemTypeSchema,
  type OwnProfile,
  tournamentPageSchema,
} from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { Hono } from "hono";

import type { ApiEnvironment } from "../../environment.ts";
import { Refusal, unavailable } from "../../refusal.ts";
import { readLocale, requirePlayer } from "../../requests.ts";
import { readAppearance, storeAppearance } from "./appearance.ts";
import type { PlayerProfileOptions } from "./dependencies.ts";
import { readPublicProfile } from "./public-profile.ts";

/** What everybody may ask about a player, and what players may ask and change about themselves. */
export function createProfileRoutes(options: PlayerProfileOptions): Hono<ApiEnvironment> {
  const { database, logger } = options;
  const routes = new Hono<ApiEnvironment>();

  routes.get("/players/:nickname", async (context) => {
    const page = tournamentPageSchema.default(1).safeParse(context.req.query("tournamentPage"));
    if (!page.success) throw new Refusal(400, "invalid_request", "There is no such page");
    const profile = await readPublicProfile(options, {
      nickname: context.req.param("nickname"),
      tournamentPage: page.data,
      locale: readLocale(context),
      requestId: context.get("requestId"),
    });
    return profile === undefined ? context.notFound() : context.json(profile);
  });

  routes.get("/profile", async (context) => {
    const { accountId } = requirePlayer(context);
    const locale = readLocale(context);
    const profile = await database
      .transaction()
      .execute((tx) => readOwnProfile(tx, options, { accountId, locale }));
    return context.json(profile);
  });

  routes.put("/profile/appearance", async (context) => {
    const { accountId } = requirePlayer(context);
    const body = appearanceSchema.safeParse(await context.req.json().catch(() => undefined));
    if (!body.success) throw new Refusal(400, "invalid_request", "All three items are needed");
    const appearance = body.data;
    await database
      .transaction()
      .execute((tx) => storeAppearance(tx, options, { accountId, appearance }));
    logger.info("appearance stored");
    return context.json(appearance satisfies Appearance);
  });

  return routes;
}

const positionOf = (type: ItemType): number => itemTypeSchema.options.indexOf(type);

async function readOwnProfile(
  tx: Transaction,
  { accounts, items }: PlayerProfileOptions,
  { accountId, locale }: { readonly accountId: string; readonly locale: string },
): Promise<OwnProfile> {
  await accounts.requireActiveAccount(tx, accountId);
  const [account] = await accounts.publicAccounts(tx, { accountIds: [accountId] });
  // A block began in this moment.
  if (account === undefined) throw unavailable();
  const owned = await items.owned(tx, accountId);
  const byText = new Intl.Collator(locale).compare;
  return {
    nickname: account.nickname,
    appearance: await readAppearance(tx, accountId),
    items: owned
      .map(({ item, source }) => {
        const { id, type, name, rarity, picture } = items.present(item, locale);
        return {
          id,
          type,
          name,
          rarity,
          starter: source === "starter",
          picture: { ...picture, alt: picture.alt ?? name },
        };
      })
      .toSorted(
        (one, other) =>
          positionOf(one.type) - positionOf(other.type) || byText(one.name, other.name),
      ),
  };
}
