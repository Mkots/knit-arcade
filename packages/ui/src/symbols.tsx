import type { ReactElement, ReactNode } from "react";

/** The name of a symbol is the text next to it, or the name of its control. In a current link, the symbol is filled. */
function Symbol({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="in-aria-[current=page]:fill-current/35 size-6 shrink-0 fill-none stroke-current stroke-2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

/** A house with a round door. */
export function LobbySymbol(): ReactElement {
  return (
    <Symbol>
      <path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" />
      <path d="M9 20v-4a3 3 0 0 1 6 0v4" />
    </Symbol>
  );
}

/** Two buttons and a cross on a knitted controller. */
export function GamesSymbol(): ReactElement {
  return (
    <Symbol>
      <path d="M7 7h10a5 5 0 0 1 4 8l-1 2a2.5 2.5 0 0 1-4 0l-1-2H9l-1 2a2.5 2.5 0 0 1-4 0l-1-2a5 5 0 0 1 4-8z" />
      <path d="M8 9.5v3M6.5 11h3M15 11h.01M17.5 11h.01" />
    </Symbol>
  );
}

/** A cup. */
export function TournamentsSymbol(): ReactElement {
  return (
    <Symbol>
      <path d="M8 4h8v6a4 4 0 0 1-8 0z" />
      <path d="M8 6H4c0 3 1.5 5 4 5M16 6h4c0 3-1.5 5-4 5M12 14v4M8 20h8" />
    </Symbol>
  );
}

/** A box with a bow. */
export function RewardsSymbol(): ReactElement {
  return (
    <Symbol>
      <path d="M4 9h16v4H4zM5.5 13h13v7h-13z" />
      <path d="M12 9v11M12 9C8 9 7 4 9.5 4S12 9 12 9zM12 9c4 0 5-5 2.5-5S12 9 12 9z" />
    </Symbol>
  );
}

/** A head and shoulders. */
export function ProfileSymbol(): ReactElement {
  return (
    <Symbol>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c0-4 3.5-6 8-6s8 2 8 6z" />
    </Symbol>
  );
}

/** Three steps of different height. */
export function RankingsSymbol(): ReactElement {
  return (
    <Symbol>
      <path d="M9 20V6h6v14M3 20v-8h6v8zM15 20v-5h6v5z" />
    </Symbol>
  );
}

/** A bag. */
export function ShopSymbol(): ReactElement {
  return (
    <Symbol>
      <path d="M5 8h14l1 12H4z" />
      <path d="M9 11V7a3 3 0 0 1 6 0v4" />
    </Symbol>
  );
}

/** Beads on a thread. */
export function WalletSymbol(): ReactElement {
  return (
    <Symbol>
      <circle cx="6" cy="15" r="3" />
      <circle cx="12" cy="9" r="3" />
      <circle cx="18" cy="15" r="3" />
      <path d="M2 19l2-2M8 13l2-2M14 11l2 2M20 17l2 2" />
    </Symbol>
  );
}

/** Two sliders. */
export function SettingsSymbol(): ReactElement {
  return (
    <Symbol>
      <path d="M3 8h8M17 8h4M3 16h4M13 16h8" />
      <circle cx="14" cy="8" r="3" />
      <circle cx="10" cy="16" r="3" />
    </Symbol>
  );
}

/** Three threads. */
export function MenuSymbol(): ReactElement {
  return (
    <Symbol>
      <path d="M4 6h16M4 12h16M4 18h16" />
    </Symbol>
  );
}

/** An edge, and an arrow towards it. */
export function SidebarSymbol(): ReactElement {
  return (
    <Symbol>
      <path d="M4 4v16M20 12H9M13 8l-4 4 4 4" />
    </Symbol>
  );
}

/** A cross-stitch. */
export function CloseSymbol(): ReactElement {
  return (
    <Symbol>
      <path d="M6 6l12 12M18 6 6 18" />
    </Symbol>
  );
}
