import type { Wallet } from "@knit-arcade/contracts";
import type { ReactElement } from "react";

import { walletTexts } from "../../texts/wallet.ts";
import { formatsFor } from "../language/formats.ts";
import { useLanguage, useTexts } from "../language/texts.ts";

// [impl:wallet/fr-012#1]
export function Balances({ wallet }: { readonly wallet: Wallet }): ReactElement {
  const texts = useTexts(walletTexts);
  const { number } = formatsFor(useLanguage());
  return (
    <dl className="flex flex-wrap gap-4">
      {(["beads", "stitches"] as const).map((currency) => (
        <div
          key={currency}
          className="stitched rounded-patch bg-linen flex min-w-0 flex-1 basis-40 flex-col px-6 py-4"
        >
          <dt className="text-bark">{texts[currency]}</dt>
          <dd className="text-2xl font-bold tabular-nums">{number(wallet[currency])}</dd>
        </div>
      ))}
    </dl>
  );
}
