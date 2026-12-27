import type { Currency } from "@knit-arcade/contracts";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { destinationTexts } from "../../texts/shell.ts";
import { walletTexts } from "../../texts/wallet.ts";
import { LoadedSection } from "../app-shell/section.tsx";
import { ExchangeSection } from "../exchange/exchange-section.tsx";
import { useTexts } from "../language/texts.ts";
import { Balances } from "./balances.tsx";
import { History } from "./history.tsx";
import { Refill } from "./refill.tsx";
import { walletQuery } from "./wallet-query.ts";

/** The frame of the wallet. Loyalty adds its section before the exchange. */
export function WalletPage({
  currency,
}: {
  readonly currency: Currency | undefined;
}): ReactElement {
  const names = useTexts(destinationTexts);
  const texts = useTexts(walletTexts);
  const wallet = useQuery(walletQuery);
  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-3xl font-bold">{names.wallet}</h1>
      <p className="text-bark max-w-[70ch]">{texts.noMoney}</p>
      <LoadedSection title={texts.balances} query={wallet} lines={6} hidesOutdated>
        {(content) => (
          <>
            <Balances wallet={content} />
            <Refill refill={content.refill} />
          </>
        )}
      </LoadedSection>
      <ExchangeSection />
      <Link to="/sessions" className="inline-flex min-h-11 items-center self-start underline">
        {texts.sessions}
      </Link>
      <History currency={currency} />
    </div>
  );
}
