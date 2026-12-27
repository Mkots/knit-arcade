import type { Account } from "@knit-arcade/contracts";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { useAccount, type Visitor } from "./account-query.ts";
import { texts } from "./texts.en.ts";

const { links } = texts;

/** The way to the account from the start page. The header of the application takes its place later. */
export function AccountLinks({ visitor }: { readonly visitor: Visitor }): ReactElement | null {
  // During a failure, nobody knows whether a guest or a player looks at the page.
  return visitor.status === "known" ? <KnownLinks initial={visitor.account} /> : null;
}

function KnownLinks({ initial }: { readonly initial: Account | null }): ReactElement {
  const account = useAccount(initial);
  return (
    <nav aria-label={links.account} className="flex flex-wrap justify-center gap-x-6 gap-y-2">
      {account === null ? (
        <>
          <Link to="/register" className="underline">
            {links.register}
          </Link>
          <Link to="/sign-in" className="underline">
            {links.signIn}
          </Link>
        </>
      ) : (
        <>
          <span className="font-bold">{links.greeting(account.nickname)}</span>
          <Link to="/account" className="underline">
            {links.account}
          </Link>
        </>
      )}
    </nav>
  );
}
