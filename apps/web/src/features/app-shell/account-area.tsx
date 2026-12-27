import type { Account, Currency, Wallet } from "@knit-arcade/contracts";
import { ProfileSymbol } from "@knit-arcade/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type ReactElement, useEffect } from "react";

import { accountLinkTexts } from "../../texts/account.ts";
import { destinationTexts } from "../../texts/shell.ts";
import { currencyTexts } from "../../texts/wallet.ts";
import { useAccount, type Visitor } from "../account/account-query.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { describeAmount } from "../wallet/amounts.ts";
import { refreshWallet, walletQuery } from "../wallet/wallet-query.ts";
import { closeMenu, PopoverMenu } from "./popover-menu.tsx";
import { shortenNumber } from "./short-number.ts";

interface AccountAreaProps {
  readonly visitor: Visitor;
  /** What the server could read in time. */
  readonly wallet: Wallet | undefined;
}

/**
 * Who the visitor is and what they have, in the header of every page. `impl:app-shell/fr-006` belongs here, as soon as it shows the active
 * boosters of the daily rewards as well.
 */
export function AccountArea({ visitor, wallet }: AccountAreaProps): ReactElement | null {
  // During a failure, nobody knows whether a guest or a player looks at the page.
  if (visitor.status !== "known") return null;
  return (
    // On small screens, a row of its own below the menu.
    <div className="flex min-h-11 basis-full flex-wrap items-center justify-end gap-x-4 gap-y-1 lg:basis-auto">
      <KnownVisitor initial={visitor.account} wallet={wallet} />
    </div>
  );
}

function KnownVisitor({
  initial,
  wallet,
}: {
  readonly initial: Account | null;
  readonly wallet: Wallet | undefined;
}): ReactElement {
  const texts = useTexts(accountLinkTexts);
  const account = useAccount(initial);
  if (account === null) return <GuestLinks />;
  return (
    <>
      <span className="font-bold">{texts.greeting(account.nickname)}</span>
      <HeaderBalances initial={wallet} />
      <AccountMenu />
    </>
  );
}

function GuestLinks(): ReactElement {
  const texts = useTexts(accountLinkTexts);
  const className = "inline-flex min-h-11 items-center underline";
  return (
    <nav aria-label={texts.account} className="flex flex-wrap items-center gap-x-6">
      <Link to="/sign-in" className={className}>
        {texts.signIn}
      </Link>
      <Link to="/register" className={className}>
        {texts.register}
      </Link>
    </nav>
  );
}

function AccountMenu(): ReactElement {
  const texts = useTexts(accountLinkTexts);
  const names = useTexts(destinationTexts);
  const className = "rounded-mark flex min-h-11 items-center px-4";
  return (
    <PopoverMenu name={texts.menu} symbol={<ProfileSymbol />}>
      <li>
        <Link to="/progress" onClick={closeMenu} className={className}>
          {names.progress}
        </Link>
      </li>
      <li>
        <Link to="/account" onClick={closeMenu} className={className}>
          {texts.account}
        </Link>
      </li>
    </PopoverMenu>
  );
}

/** Both balances. After a failed request an older value may be wrong, so it is not shown either. */
function HeaderBalances({ initial }: { readonly initial: Wallet | undefined }): ReactElement {
  const texts = useTexts(accountLinkTexts);
  const client = useQueryClient();
  const { data, error } = useQuery({
    ...walletQuery,
    ...(initial !== undefined && { initialData: initial }),
    // The server has just read it. A page that gets the focus again asks again.
    refetchOnMount: false,
  });
  useEffect(() => {
    // The browser brought the page back from its memory.
    const refresh = ({ persisted }: PageTransitionEvent): void => {
      if (persisted) void refreshWallet(client);
    };
    addEventListener("pageshow", refresh);
    return () => removeEventListener("pageshow", refresh);
  }, [client]);

  if (error !== null) return <span>{texts.balancesUnavailable}</span>;
  if (data === undefined) return <span className="text-bark">{texts.balancesPending}</span>;
  return (
    <>
      <HeaderBalance currency="beads" balance={data.beads} />
      <HeaderBalance currency="stitches" balance={data.stitches} />
    </>
  );
}

function HeaderBalance({
  currency,
  balance,
}: {
  readonly currency: Currency;
  readonly balance: number;
}): ReactElement {
  const language = useLanguage();
  const whole = describeAmount(balance, currency, language);
  const names = useTexts(currencyTexts);
  const short = shortenNumber(balance, language);
  if (short === undefined) return <span className="tabular-nums">{whole}</span>;
  return (
    <span className="tabular-nums">
      <span className="sr-only lg:not-sr-only">{whole}</span>
      <span aria-hidden="true" className="lg:hidden">
        {short} {names[currency]}
      </span>
    </span>
  );
}
