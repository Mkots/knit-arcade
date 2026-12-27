import { itemTypeSchema } from "@knit-arcade/contracts";
import { createFileRoute, redirect } from "@tanstack/react-router";
import type { ReactElement } from "react";
import { z } from "zod";

import { loadVisitor } from "../features/account/account-query.ts";
import { describePage } from "../features/app-shell/page-title.ts";
import { textsIn } from "../features/language/texts.ts";
import { Collection } from "../features/shop/collection.tsx";
import { loadCollection, loadShop } from "../features/shop/get-shop.ts";
import { ItemsForSale, ShopFrame } from "../features/shop/shop-page.tsx";
import { destinationTexts } from "../texts/shell.ts";

export const Route = createFileRoute("/shop")({
  validateSearch: z.object({
    type: itemTypeSchema.optional().catch(undefined),
    view: z.literal("collection").optional().catch(undefined),
  }),
  loaderDeps: ({ search: { view } }) => ({ view }),
  loader: async ({ context: { language }, deps: { view } }) => {
    if (view === undefined) return { shop: await loadShop(language) };
    const visitor = await loadVisitor();
    if (visitor.status === "known" && visitor.account === null) {
      throw redirect({ to: "/sign-in", search: { to: "/shop?view=collection" } });
    }
    return { collection: await loadCollection(language) };
  },
  // Balance and ownership belong to one player.
  headers: () => ({ "cache-control": "private, no-store" }),
  head: ({ match: { context } }) =>
    describePage(context.language, textsIn(destinationTexts, context.language).shop),
  component: Page,
});

function Page(): ReactElement {
  const { type, view } = Route.useSearch();
  const { shop, collection } = Route.useLoaderData();
  return (
    <ShopFrame>
      {view === "collection" ? (
        <Collection initial={collection} />
      ) : (
        <ItemsForSale initial={shop} type={type} />
      )}
    </ShopFrame>
  );
}
