import { type ItemType, itemTypeSchema, type Offer, type Shop } from "@knit-arcade/contracts";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "@tanstack/react-router";
import { type ReactElement, type ReactNode, useState } from "react";

import { destinationTexts } from "../../texts/shell.ts";
import { itemGroupTexts, itemTypeTexts, shopTexts } from "../../texts/shop.ts";
import { ActionButton } from "../app-shell/action-button.tsx";
import { LoadedSection } from "../app-shell/section.tsx";
import { Instant } from "../language/instant.tsx";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeAmount } from "../wallet/amounts.ts";
import { shopQuery } from "./get-shop.ts";
import { ItemPicture, LINK, LookLink, Rarity } from "./item-parts.tsx";
import { PurchaseDialog, type PurchaseIntent } from "./purchase-dialog.tsx";

const LINES = 12;

const CHOICE =
  "rounded-patch border-seam bg-linen aria-[current=page]:bg-berry aria-[current=page]:text-wool inline-flex min-h-11 items-center border px-4 py-2 aria-[current=page]:font-bold";
/** A link stands for exactly its address. */
const EXACT = { exact: true, includeSearch: true };

/** The frame of both views, which are links and work without scripts. */
export function ShopFrame({ children }: { readonly children: ReactNode }): ReactElement {
  const texts = useTexts(shopTexts);
  const names = useTexts(destinationTexts);
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{names.shop}</h1>
      <nav aria-label={texts.views}>
        <ul className="flex flex-wrap gap-3">
          <li>
            <Link to="/shop" activeOptions={EXACT} className={CHOICE}>
              {texts.forSale}
            </Link>
          </li>
          <li>
            <Link
              to="/shop"
              search={{ view: "collection" }}
              activeOptions={EXACT}
              className={CHOICE}
            >
              {texts.collection}
            </Link>
          </li>
        </ul>
      </nav>
      {children}
    </div>
  );
}

interface ItemsForSaleProps {
  /** What the server read for the first view of the page. */
  readonly initial: Shop | undefined;
  readonly type: ItemType | undefined;
}

// [impl:shop/fr-004#1]
export function ItemsForSale({ initial, type }: ItemsForSaleProps): ReactElement {
  const texts = useTexts(shopTexts);
  const query = useQuery({
    ...shopQuery(useLanguage()),
    ...(initial !== undefined && { initialData: initial, refetchOnMount: false }),
  });
  const [intent, setIntent] = useState<PurchaseIntent>();
  const [boughtId, setBoughtId] = useState<string>();
  const select = ({ items }: Shop): readonly Offer[] =>
    type === undefined ? items : items.filter((item) => item.type === type);
  const { data } = query;
  return (
    <>
      <LoadedSection
        title={texts.forSale}
        query={query}
        lines={LINES}
        isEmpty={(shop) => select(shop).length === 0}
        empty={{ text: type === undefined ? texts.empty : texts.emptyType }}
        controls={
          <>
            {data !== undefined && <Situation shop={data} />}
            <TypeFilter />
          </>
        }
      >
        {(shop) => (
          <ul className="xs:grid-cols-2 grid gap-6 lg:grid-cols-3">
            {select(shop).map((offer) => (
              <OfferCard
                key={offer.id}
                offer={offer}
                isOpen={shop.open}
                isNew={offer.id === boughtId}
                onBuy={() => setIntent({ offer, operationId: crypto.randomUUID() })}
              />
            ))}
          </ul>
        )}
      </LoadedSection>
      {intent !== undefined && (
        <PurchaseDialog
          key={intent.operationId}
          intent={intent}
          stitches={data?.stitches ?? 0}
          // A dialog says a moment late that it was closed, and the next one may be open by then.
          onClose={() => setIntent((current) => (current === intent ? undefined : current))}
          onBought={() => {
            setBoughtId(intent.offer.id);
            setIntent(undefined);
          }}
        />
      )}
    </>
  );
}

/** What counts for all items: the balance, and whether anything can be bought. */
function Situation({ shop: { open, stitches } }: { readonly shop: Shop }): ReactElement {
  const texts = useTexts(shopTexts);
  const language = useLanguage();
  return (
    <>
      {!open && <p className="rounded-mark border-seam border p-4">{texts.closed}</p>}
      {stitches !== null && (
        <p className="font-bold">{texts.balance(describeAmount(stitches, "stitches", language))}</p>
      )}
      {open && stitches !== null && (
        <noscript>
          <p>{texts.noScript}</p>
        </noscript>
      )}
    </>
  );
}

function TypeFilter(): ReactElement {
  const texts = useTexts(shopTexts);
  const groups = useTexts(itemGroupTexts);
  return (
    <nav aria-label={texts.filter}>
      <ul className="flex flex-wrap gap-3">
        <li>
          <Link to="/shop" activeOptions={EXACT} className={CHOICE}>
            {texts.all}
          </Link>
        </li>
        {itemTypeSchema.options.map((type) => (
          <li key={type}>
            <Link to="/shop" search={{ type }} activeOptions={EXACT} className={CHOICE}>
              {groups[type]}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

interface OfferCardProps {
  readonly offer: Offer;
  readonly isOpen: boolean;
  /** Bought a moment ago on this page. */
  readonly isNew: boolean;
  readonly onBuy: () => void;
}

function OfferCard({ offer, isOpen, isNew, onBuy }: OfferCardProps): ReactElement {
  const texts = useTexts(shopTexts);
  const types = useTexts(itemTypeTexts);
  const language = useLanguage();
  const { name, description, picture, type, rarity, price, saleEndsAt } = offer;
  return (
    <li className="rounded-patch bg-linen shadow-patch flex min-w-0 flex-col overflow-hidden">
      <ItemPicture picture={picture} />
      <div className="flex flex-1 flex-col gap-3 p-4 wrap-anywhere">
        <h3 className="text-xl font-bold">{name}</h3>
        <p>{description}</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt className="text-bark">{texts.kind}</dt>
          <dd>{types[type]}</dd>
          <dt className="text-bark">{texts.rarity}</dt>
          <dd>
            <Rarity rarity={rarity} />
          </dd>
          <dt className="text-bark">{texts.price}</dt>
          <dd className="font-bold">{describeAmount(price, "stitches", language)}</dd>
          {saleEndsAt !== null && (
            <>
              <dt className="text-bark">{texts.until}</dt>
              <dd>
                <Instant value={saleEndsAt} isEnd />
              </dd>
            </>
          )}
        </dl>
        <div className="mt-auto flex flex-col items-start">
          <NextStep offer={offer} isOpen={isOpen} isNew={isNew} onBuy={onBuy} />
        </div>
      </div>
    </li>
  );
}

/** What this visitor can do with the item. The platform has said it, and decides again at the purchase. */
function NextStep({ offer, isOpen, isNew, onBuy }: OfferCardProps): ReactElement | null {
  const texts = useTexts(shopTexts);
  const language = useLanguage();
  // The language and the filter of the page stay the same after the way through the account.
  const to = useLocation({ select: ({ publicHref }) => publicHref });
  const { name, owned, missing } = offer;
  if (owned === undefined || missing === undefined) {
    return (
      <Link to="/sign-in" search={{ to }} aria-label={texts.signInFor(name)} className={LINK}>
        {texts.signIn}
      </Link>
    );
  }
  if (owned) {
    return (
      <>
        <p className="font-bold">{texts.owned}</p>
        <LookLink item={offer} takesFocus={isNew} />
      </>
    );
  }
  if (missing > 0) return <p>{texts.missing(describeAmount(missing, "stitches", language))}</p>;
  if (!isOpen) return null;
  return (
    <ActionButton aria-label={texts.buyItem(name)} onClick={onBuy}>
      {texts.buy}
    </ActionButton>
  );
}
