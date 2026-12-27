import {
  missingStitchesDetailsSchema,
  type Offer,
  priceChangedDetailsSchema,
  purchaseSchema,
} from "@knit-arcade/contracts";
import { Dialog } from "@knit-arcade/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type ReactElement, useEffect, useRef, useState } from "react";

import { amountRefusalTexts, purchaseTexts, refusalTexts, shopTexts } from "../../texts/shop.ts";
import { ActionButton } from "../app-shell/action-button.tsx";
import { useNotices } from "../app-shell/notices.tsx";
import { askPlatform, PlatformError } from "../gateway/ask-platform.ts";
import type { Language } from "../language/languages.ts";
import { textsIn, useLanguage, useTexts } from "../language/texts.ts";
import { describeAmount } from "../wallet/amounts.ts";
import { refreshWallet } from "../wallet/wallet-query.ts";
import { refreshShop, showPurchase } from "./get-shop.ts";

/** How often a purchase whose answer got lost is repeated by itself. */
const REPETITIONS = 2;
const PAUSE_MS = 500;

/** One opening of the dialog. */
export interface PurchaseIntent {
  readonly offer: Offer;
  /** The key that all repetitions of the purchase share. */
  readonly operationId: string;
}

interface PurchaseDialogProps {
  readonly intent: PurchaseIntent;
  /** The balance of the player now. */
  readonly stitches: number;
  readonly onClose: () => void;
  /** The purchase succeeded while the dialog was open. */
  readonly onBought: () => void;
}

/** The question before a purchase. */
// [impl:shop/fr-015#1]
export function PurchaseDialog({
  intent,
  stitches,
  onClose,
  onBought,
}: PurchaseDialogProps): ReactElement {
  const texts = useTexts(purchaseTexts);
  const shop = useTexts(shopTexts);
  const language = useLanguage();
  const { offer } = intent;
  const [price, setPrice] = useState(offer.price);
  const { mutate, error, isPending } = usePurchase({ intent, onBought, onPriceChange: setPrice });
  const balance = (amount: number): string => describeAmount(amount, "stitches", language);
  const missing = Math.max(0, price - stitches);
  const isPossible = !isPending && missing === 0 && canTryAgain(error);

  return (
    <Dialog open title={texts.title(offer.name)} closeLabel={texts.cancel} onClose={onClose}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt>{shop.price}</dt>
        <dd className="font-bold">{balance(price)}</dd>
        <dt>{texts.now}</dt>
        <dd>{balance(stitches)}</dd>
        {missing === 0 && (
          <>
            <dt>{texts.afterwards}</dt>
            <dd>{balance(stitches - price)}</dd>
          </>
        )}
      </dl>
      {missing > 0 && readCode(error) !== "insufficient_balance" && (
        <p>{shop.missing(balance(missing))}</p>
      )}
      <output className="font-bold">
        {isPending && texts.running}
        {!isPending && error !== null && describeRefusal(error, language)}
      </output>
      <PurchaseButton
        text={texts.confirm(balance(price))}
        isPossible={isPossible}
        onConfirm={() => mutate(price)}
      />
    </Dialog>
  );
}

interface PurchaseButtonProps {
  readonly text: string;
  readonly isPossible: boolean;
  readonly onConfirm: () => void;
}

/** Stays where it is while it cannot be used, so that nobody loses the focus. */
// [impl:shop/fr-016#1]
function PurchaseButton({ text, isPossible, onConfirm }: PurchaseButtonProps): ReactElement {
  return (
    <ActionButton
      {...(!isPossible && { "aria-disabled": true })}
      onClick={() => {
        if (isPossible) onConfirm();
      }}
    >
      {text}
    </ActionButton>
  );
}

interface PurchaseOptions {
  readonly intent: PurchaseIntent;
  readonly onBought: () => void;
  readonly onPriceChange: (price: number) => void;
}

/** It also ends well if the player closes the dialog before the answer. */
function usePurchase({ intent, onBought, onPriceChange }: PurchaseOptions) {
  const { offer, operationId } = intent;
  const texts = useTexts(purchaseTexts);
  const language = useLanguage();
  const client = useQueryClient();
  const notices = useNotices();
  const isShown = useRef(false);
  useEffect(() => {
    isShown.current = true;
    return () => {
      isShown.current = false;
    };
  }, []);
  return useMutation({
    mutationFn: (price: number) =>
      askPlatform(`/shop/${offer.id}/purchase`, {
        method: "POST",
        body: { price },
        idempotencyKey: operationId,
        schema: purchaseSchema,
      }),
    retry: (count, error) => count < REPETITIONS && readCode(error) === "unavailable",
    retryDelay: PAUSE_MS,
    onSuccess: (purchase) => {
      showPurchase(client, language, purchase);
      notices.show(texts.bought(offer.name));
      if (isShown.current) onBought();
    },
    onError: (error) => {
      if (!isShown.current) {
        notices.show(texts.failed(offer.name, describeRefusal(error, language)));
        return;
      }
      const changed = priceChangedDetailsSchema.safeParse(readDetails(error, "price_changed"));
      if (changed.success) onPriceChange(changed.data.price);
    },
    // The page never calculates a balance.
    onSettled: () => {
      void refreshShop(client);
      void refreshWallet(client);
    },
  });
}

const readCode = (error: Error | null): string | undefined =>
  error instanceof PlatformError ? error.code : undefined;

const readDetails = (error: Error, code: string): unknown =>
  error instanceof PlatformError && error.code === code ? error.details : undefined;

/** Everything else is decided, and stays the same for this intent. */
function canTryAgain(error: Error | null): boolean {
  const code = readCode(error);
  return code === undefined || ["unavailable", "price_changed"].includes(code);
}

type PlainCode = keyof typeof refusalTexts.en;

const isPlain = (code: string | undefined): code is PlainCode =>
  code !== undefined && Object.hasOwn(refusalTexts.en, code);

/** Why the item was not bought, and what the player can do. */
function describeRefusal(error: Error, language: Language): string {
  const texts = textsIn(refusalTexts, language);
  const amounts = textsIn(amountRefusalTexts, language);
  const describe = (amount: number): string => describeAmount(amount, "stitches", language);
  const changed = priceChangedDetailsSchema.safeParse(readDetails(error, "price_changed"));
  if (changed.success) return amounts.price_changed(describe(changed.data.price));
  const lacking = missingStitchesDetailsSchema.safeParse(
    readDetails(error, "insufficient_balance"),
  );
  if (lacking.success) return amounts.insufficient_balance(describe(lacking.data.missing));
  const code = readCode(error);
  return isPlain(code) ? texts[code] : texts.unknown;
}
