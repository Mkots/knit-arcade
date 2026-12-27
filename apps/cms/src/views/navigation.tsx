import { NavGroup } from "@payloadcms/ui";
import type { ServerProps } from "payload";

import { readActor } from "../administrators/permissions.ts";
import { NavigationLink } from "./navigation-link.tsx";
import { mayOpen, PAGES } from "./paths.ts";

/** The links to our own pages, for those who may open them. */
export function Navigation({ user, payload }: ServerProps) {
  const permissions = readActor(user)?.permissions;
  if (permissions === undefined) return null;
  const { admin } = payload.config.routes;
  return (
    <NavGroup label="Operation">
      {Object.values(PAGES)
        .filter((page) => mayOpen(page, permissions))
        .map(({ label, path }) => (
          <NavigationLink key={path} label={label} href={admin + path} />
        ))}
    </NavGroup>
  );
}
