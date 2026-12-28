import type { Permission } from "@knit-arcade/contracts";

interface Page {
  readonly label: string;
  /** Below the address of the panel. */
  readonly path: `/${string}`;
  /** Without one, every administrator may open the page. */
  readonly needs?: Permission;
}

/** The pages that this repository adds to the panel. */
export const PAGES = {
  players: { label: "Players", path: "/players", needs: "players.read" },
  tournaments: { label: "Cancel a tournament", path: "/tournaments", needs: "tournaments.cancel" },
  switches: { label: "Switches", path: "/switches" },
  audit: { label: "Audit", path: "/audit", needs: "audit.read" },
  accessTokens: { label: "Access tokens", path: "/access-tokens" },
} as const satisfies Readonly<Record<string, Page>>;

export const mayOpen = ({ needs }: Page, permissions: readonly Permission[]): boolean =>
  needs === undefined || permissions.includes(needs);

/** The configuration of the pages for Payload. */
export const views = {
  players: { Component: "/views/pages.tsx#PlayersPage", path: PAGES.players.path, exact: true },
  tournaments: {
    Component: "/views/pages.tsx#TournamentsPage",
    path: PAGES.tournaments.path,
    exact: true,
  },
  switches: { Component: "/views/pages.tsx#SwitchesPage", path: PAGES.switches.path, exact: true },
  audit: { Component: "/views/pages.tsx#AuditPage", path: PAGES.audit.path, exact: true },
  accessTokens: {
    Component: "/views/pages.tsx#AccessTokensPage",
    path: PAGES.accessTokens.path,
    exact: true,
  },
};
