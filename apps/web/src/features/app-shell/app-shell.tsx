import type { Boosters, Wallet } from "@knit-arcade/contracts";
import { KnittedBand } from "@knit-arcade/ui";
import { Link, useMatches } from "@tanstack/react-router";
import { type ReactElement, type ReactNode, useEffect, useRef } from "react";

import { shellTexts } from "../../texts/shell.ts";
import type { Visitor } from "../account/account-query.ts";
import { OtherLanguage } from "../language/language-choice.tsx";
import { useTexts } from "../language/texts.ts";
import { AccountArea } from "./account-area.tsx";
import { BottomBar } from "./bottom-bar.tsx";
import { Connection } from "./connection.tsx";
import { Menu } from "./menu.tsx";
import { NoticesProvider, VisibleNotices } from "./notices.tsx";
import { OperatorNotice } from "./operator-notice.tsx";
import { PageChange } from "./page-change.tsx";
import { Sidebar } from "./sidebar.tsx";
import { CONTENT_ID, SkipLink } from "./skip-link.tsx";

declare module "@tanstack/react-router" {
  interface StaticDataRouteOption {
    /** A game is open on this page, so the bar at the bottom is hidden. The page has its own way back. */
    readonly playPage?: boolean;
  }
}

interface AppShellProps {
  readonly visitor: Visitor;
  readonly wallet: Wallet | undefined;
  readonly boosters: Boosters | undefined;
  readonly footer: ReactNode;
  readonly children: ReactNode;
}

/** The frame that all pages share. The order of the elements is the order of the focus. */
export function AppShell({
  visitor,
  wallet,
  boosters,
  footer,
  children,
}: AppShellProps): ReactElement {
  const texts = useTexts(shellTexts);
  const isPlayPage = useMatches({
    select: (matches) => matches.some(({ staticData }) => staticData.playPage === true),
  });
  return (
    <NoticesProvider>
      <div className="flex min-h-dvh flex-col">
        <SkipLink />
        <Connection />
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 lg:px-6">
          <Link
            to="/"
            activeOptions={{ exact: true }}
            className="flex min-h-11 items-center text-xl font-bold"
          >
            {texts.brand}
          </Link>
          <Menu />
          <AccountArea visitor={visitor} wallet={wallet} boosters={boosters} />
        </header>
        <KnittedBand />
        <OperatorNotice />
        <OtherLanguage />
        <div className="flex flex-1">
          <Sidebar />
          {/* [impl:app-shell/fr-009#1] */}
          <main
            id={CONTENT_ID}
            tabIndex={-1}
            className="mx-auto w-full max-w-300 min-w-0 flex-1 px-4 py-8 wrap-anywhere lg:px-6"
          >
            {children}
          </main>
        </div>
        {footer}
        <BottomEdge>
          <VisibleNotices />
          {!isPlayPage && <BottomBar />}
        </BottomEdge>
        <PageChange />
      </div>
    </NoticesProvider>
  );
}

/** Stays at the bottom of the window, and tells the browser its height, so that it never covers the element with the focus. */
function BottomEdge({ children }: { readonly children: ReactNode }): ReactElement {
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const edge = element.current;
    if (edge === null) return;
    const observer = new ResizeObserver(() => {
      document.documentElement.style.scrollPaddingBottom = `${edge.offsetHeight}px`;
      if (document.activeElement?.closest("main") !== null) {
        document.activeElement?.scrollIntoView({ block: "nearest" });
      }
    });
    observer.observe(edge);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={element} className="sticky bottom-0 z-10">
      {children}
    </div>
  );
}
