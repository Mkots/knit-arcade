import { randomUUID } from "node:crypto";

import { publish, showPictures } from "./games.ts";
import { changeWallet, describeStitches } from "./ledger.ts";
import { test as base } from "./player.ts";

const YESTERDAY = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

const picture = {
  path: "public/cms/item.webp",
  width: 512,
  height: 512,
  type: "image/webp",
  bytes: 1000,
  alt: { en: "Something made of wool" },
};

/** An avatar that is for sale since yesterday, with the changes that a test needs. */
function describeItem(name: string, change: object) {
  return {
    type: "avatar",
    rarity: "common",
    origin: "shop",
    name: { en: name },
    description: { en: `The description of ${name}.` },
    picture,
    saleStartsAt: YESTERDAY,
    saleEndsAt: null,
    ...change,
  };
}

type OfferItems = (
  offers: Readonly<Record<string, object>>,
) => Promise<{ readonly withdraw: (name: string) => Promise<void> }>;

/** Publishes items by their names. They are withdrawn after the test, because all tests share one shop. */
export const test = base.extend<{ offerItems: OfferItems }>({
  offerItems: async ({ page }, use) => {
    await showPictures(page);
    const forSale = new Map<string, string>();
    const withdraw = async (names: readonly string[]): Promise<void> => {
      const ids = names.flatMap((name) => forSale.get(name) ?? []);
      for (const name of names) forSale.delete(name);
      if (ids.length === 0) return;
      await publish(
        ...ids.map((id) => ({ kind: "item" as const, id, version: 2, document: null })),
      );
    };
    await use(async (offers) => {
      const items = Object.entries(offers).map(([name, change]) => {
        const id = randomUUID();
        forSale.set(name, id);
        return { kind: "item" as const, id, version: 1, document: describeItem(name, change) };
      });
      await publish(...items);
      return { withdraw: (name) => withdraw([name]) };
    });
    await withdraw([...forSale.keys()]);
  },
});

export async function giveStitches(email: string, amount: number): Promise<void> {
  await changeWallet(email, (wallet, tx, id) => wallet.post(tx, describeStitches(id, amount)));
}
