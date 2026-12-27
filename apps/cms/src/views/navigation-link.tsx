"use client";

import { Link, usePathname } from "@payloadcms/ui";

/** Looks like the links that Payload has for collections. */
export function NavigationLink({ label, href }: { readonly label: string; readonly href: string }) {
  const isCurrent = usePathname() === href;
  return (
    <div className="nav__link-wrapper">
      <Link
        className={`nav__link${isCurrent ? " nav__link--selected" : ""}`}
        href={href}
        prefetch={false}
        aria-current={isCurrent ? "page" : undefined}
      >
        <span className="nav__link-label">{label}</span>
      </Link>
    </div>
  );
}
