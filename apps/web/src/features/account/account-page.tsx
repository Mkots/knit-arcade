import type { Account } from "@knit-arcade/contracts";
import type { ReactElement } from "react";

import { accountTexts } from "../../texts/account.ts";
import { addressIn } from "../language/languages.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { AccountLayout } from "./account-layout.tsx";
import { useAccount, type Visitor } from "./account-query.ts";
import { SECTIONS } from "./sections.ts";

/** The loader has sent guests to the sign-in already. */
export function AccountPage({ visitor }: { readonly visitor: Visitor }): ReactElement {
  const texts = useTexts(accountTexts);
  const language = useLanguage();
  return (
    <AccountLayout title={texts.title}>
      {visitor.status === "known" ? (
        <AccountDetails initial={visitor.account} />
      ) : (
        <>
          <p role="alert">{texts.unavailable}</p>
          <a
            href={addressIn(language, "/account")}
            className="inline-flex min-h-11 items-center underline"
          >
            {texts.retry}
          </a>
        </>
      )}
    </AccountLayout>
  );
}

function AccountDetails({ initial }: { readonly initial: Account | null }): ReactElement | null {
  const texts = useTexts(accountTexts);
  const language = useLanguage();
  const account = useAccount(initial);
  // The page is about to be loaded again.
  if (account === null) return null;
  return (
    <>
      <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-[auto_1fr]">
        <dt className="font-bold">{texts.nickname}</dt>
        <dd className="mb-2 break-words sm:mb-0">{account.nickname}</dd>
        <dt className="font-bold">{texts.address}</dt>
        <dd className="mb-2 min-w-0 break-words sm:mb-0">
          {account.email}
          <span className="text-bark block text-sm">
            {account.emailConfirmed ? texts.confirmed : texts.unconfirmed}
          </span>
        </dd>
        <dt className="font-bold">{texts.registered}</dt>
        <dd>
          <time dateTime={account.registeredAt}>{account.registeredAt.slice(0, 10)}</time>
        </dd>
      </dl>
      {SECTIONS.map(({ id, describeTitle, Content }) => (
        <section key={id} aria-labelledby={id} className="flex flex-col gap-4">
          <h2 id={id} className="text-xl font-bold">
            {describeTitle(language)}
          </h2>
          <Content />
        </section>
      ))}
    </>
  );
}
