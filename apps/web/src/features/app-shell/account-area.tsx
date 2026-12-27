import type { Account } from "@knit-arcade/contracts";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { accountLinkTexts } from "../../texts/account.ts";
import { useTexts } from "../language/texts.ts";
import { useAccount, type Visitor } from "./account-query.ts";

const LINK = "inline-flex min-h-11 items-center underline";

/** The way to the account in the header. The account area of the shell takes its place later. */
export function AccountLinks({ visitor }: { readonly visitor: Visitor }): ReactElement | null {
  // During a failure, nobody knows whether a guest or a player looks at the page.
  return visitor.status === "known" ? <KnownLinks initial={visitor.account} /> : null;
}

function KnownLinks({ initial }: { readonly initial: Account | null }): ReactElement {
  const texts = useTexts(accountLinkTexts);
  const account = useAccount(initial);
  return (
    // On small screens, a row of its own below the menu.
    <nav
      aria-label={texts.account}
      className="flex basis-full flex-wrap items-center justify-end gap-x-6 lg:basis-auto"
    >
      {account === null ? (
        <>
          <Link to="/sign-in" className={LINK}>
            {texts.signIn}
          </Link>
          <Link to="/register" className={LINK}>
            {texts.register}
          </Link>
        </>
      ) : (
        <>
          <span className="font-bold">{texts.greeting(account.nickname)}</span>
          <Link to="/account" className={LINK}>
            {texts.account}
          </Link>
        </>
      )}
    </nav>
  );
}
