import { type CollectedItem, type Inventory, itemTypeSchema } from "@knit-arcade/contracts";
import { useQuery } from "@tanstack/react-query";
import { type ReactElement, useId } from "react";

import { collectionTexts, itemGroupTexts, shopTexts } from "../../texts/shop.ts";
import { LoadedSection } from "../app-shell/section.tsx";
import { Instant } from "../language/instant.tsx";
import { useLanguage, useTexts } from "../language/texts.ts";
import { collectionQuery } from "./get-shop.ts";
import { ItemPicture, LookLink, Rarity } from "./item-parts.tsx";

const LINES = 12;

interface CollectionProps {
  /** What the server read for the first view of the page. */
  readonly initial: Inventory | undefined;
}

/** Everything that the player owns. */
// [impl:shop/fr-011#1]
export function Collection({ initial }: CollectionProps): ReactElement {
  const texts = useTexts(collectionTexts);
  const query = useQuery({
    ...collectionQuery(useLanguage()),
    ...(initial !== undefined && { initialData: initial, refetchOnMount: false }),
  });
  return (
    <LoadedSection
      title={useTexts(shopTexts).collection}
      query={query}
      lines={LINES}
      isEmpty={({ items }) => items.length === 0}
      empty={{ text: texts.empty }}
    >
      {({ items }) => <Groups items={items} />}
    </LoadedSection>
  );
}

function Groups({ items }: Inventory): ReactElement {
  const names = useTexts(itemGroupTexts);
  const byType = Map.groupBy(items, ({ type }) => type);
  return (
    <div className="flex flex-col gap-6">
      {itemTypeSchema.options.map((type) => {
        const group = byType.get(type);
        return group && <Group key={type} title={names[type]} items={group} />;
      })}
    </div>
  );
}

interface GroupProps extends Inventory {
  readonly title: string;
}

function Group({ title, items }: GroupProps): ReactElement {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-4">
      <h3 id={titleId} className="text-lg font-bold">
        {title}
      </h3>
      <ul className="xs:grid-cols-2 grid gap-6 lg:grid-cols-4">
        {items.map((item) => (
          <CollectedCard key={item.id} item={item} />
        ))}
      </ul>
    </section>
  );
}

function CollectedCard({ item }: { readonly item: CollectedItem }): ReactElement {
  const texts = useTexts(collectionTexts);
  const { name, picture, rarity, acquiredAt, source } = item;
  return (
    <li className="rounded-patch bg-linen shadow-patch flex min-w-0 flex-col overflow-hidden">
      <ItemPicture picture={picture} />
      <div className="flex flex-1 flex-col items-start gap-2 p-4 wrap-anywhere">
        <h4 className="text-lg font-bold">{name}</h4>
        <p>
          <Rarity rarity={rarity} />
        </p>
        <p className="text-bark text-sm">
          {texts[source]} {acquiredAt !== null && <Instant value={acquiredAt} />}
        </p>
        <LookLink item={item} />
      </div>
    </li>
  );
}
