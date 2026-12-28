import type { Permission } from "@knit-arcade/contracts";
import { Gutter, SetStepNav } from "@payloadcms/ui";
import { DefaultTemplate } from "@payloadcms/ui/rsc";
import type { AdminViewServerProps } from "payload";
import type { ReactNode } from "react";

import { AccessTokens } from "../access-tokens/page.tsx";
import { readActor } from "../administrators/permissions.ts";
import { Frame } from "../panel/frame.tsx";
import { AuditTables } from "./audit.tsx";
import { mayOpen, PAGES } from "./paths.ts";
import { Players } from "./players.tsx";
import { Switches } from "./switches.tsx";
import { Tournaments } from "./tournaments.tsx";

export function PlayersPage(props: AdminViewServerProps) {
  return renderPage(props, "players", (permissions) => <Players permissions={permissions} />);
}

export function TournamentsPage(props: AdminViewServerProps) {
  return renderPage(props, "tournaments", () => <Tournaments />);
}

export function SwitchesPage(props: AdminViewServerProps) {
  return renderPage(props, "switches", (permissions) => (
    <Switches mayChange={permissions.includes("switches.change")} />
  ));
}

export function AuditPage(props: AdminViewServerProps) {
  const source = props.searchParams?.["source"] === "cms" ? "cms" : "platform";
  return renderPage(props, "audit", () => <AuditTables key={source} source={source} />);
}

export function AccessTokensPage(props: AdminViewServerProps) {
  return renderPage(props, "accessTokens", (permissions) => (
    <AccessTokens permissions={permissions} />
  ));
}

/** Payload shows a page of our own to everybody, without its frame. The endpoints behind it check the permission again. */
function renderPage(
  { initPageResult, params, searchParams, server }: AdminViewServerProps,
  name: keyof typeof PAGES,
  render: (permissions: readonly Permission[]) => ReactNode,
) {
  const { req, permissions, visibleEntities, locale } = initPageResult;
  const { admin } = req.payload.config.routes;
  const page = PAGES[name];
  const actor = readActor(req.user);
  if (actor === undefined) {
    const redirect = encodeURIComponent(admin + page.path);
    return server.redirect(`${admin}/login?redirect=${redirect}`);
  }
  return (
    <DefaultTemplate
      i18n={req.i18n}
      {...(locale === undefined ? {} : { locale })}
      params={params ?? {}}
      payload={req.payload}
      permissions={permissions}
      req={req}
      searchParams={searchParams ?? {}}
      {...(req.user === null ? {} : { user: req.user })}
      visibleEntities={visibleEntities}
    >
      <SetStepNav nav={[{ label: page.label }]} />
      <Gutter>
        <Frame>
          <h1>{page.label}</h1>
          {mayOpen(page, actor.permissions) ? (
            render(actor.permissions)
          ) : (
            <p>None of your roles allows this page.</p>
          )}
        </Frame>
      </Gutter>
    </DefaultTemplate>
  );
}
