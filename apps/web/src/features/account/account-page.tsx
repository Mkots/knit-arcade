import type { Account } from "@knit-arcade/contracts";
import type { ReactElement } from "react";

import { AccountLayout } from "./account-layout.tsx";
import { useAccount, type Visitor } from "./account-query.ts";
import { SECTIONS } from "./sections.ts";
import { texts } from "./texts.en.ts";

const { account: accountTexts } = texts;

/** The loader has sent guests to the sign-in already. */
export function AccountPage({ visitor }: { readonly visitor: Visitor }): ReactElement {
  return (
    <AccountLayout title={accountTexts.title}>
      {visitor.status === "known" ? (
        <AccountDetails initial={visitor.account} />
      ) : (
        <>
          <p role="alert">{accountTexts.unavailable}</p>
          <a href="/account" className="underline">
            {accountTexts.retry}
          </a>
        </>
      )}
    </AccountLayout>
  );
}

function AccountDetails({ initial }: { readonly initial: Account | null }): ReactElement | null {
  const account = useAccount(initial);
  // The page is about to be loaded again.
  if (account === null) return null;
  return (
    <>
      <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-[auto_1fr]">
        <dt className="font-bold">{accountTexts.nickname}</dt>
        <dd className="mb-2 break-words sm:mb-0">{account.nickname}</dd>
        <dt className="font-bold">{texts.fields.address}</dt>
        <dd className="mb-2 min-w-0 break-words sm:mb-0">
          {account.email}
          <span className="text-bark block text-sm">
            {account.emailConfirmed ? accountTexts.confirmed : accountTexts.unconfirmed}
          </span>
        </dd>
        <dt className="font-bold">{accountTexts.registered}</dt>
        <dd>
          <time dateTime={account.registeredAt}>{account.registeredAt.slice(0, 10)}</time>
        </dd>
      </dl>
      {SECTIONS.map(({ id, title, Content }) => (
        <section key={id} aria-labelledby={id} className="flex flex-col gap-4">
          <h2 id={id} className="text-xl font-bold">
            {title}
          </h2>
          <Content />
        </section>
      ))}
    </>
  );
}
