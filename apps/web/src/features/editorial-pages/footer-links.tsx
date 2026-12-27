import type { Site } from "@knit-arcade/contracts";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { editorialTexts } from "../../texts/lobby.ts";
import { useTexts } from "../language/texts.ts";
import { FOOTER_SLUGS } from "./footer-slugs.ts";

/** The links to the pages about the platform and its rules, each only while its page is published. */
export function FooterLinks({ pages }: Pick<Site, "pages">): ReactElement {
  const texts = useTexts(editorialTexts);
  const published = FOOTER_SLUGS.flatMap((slug) => pages.find((page) => page.slug === slug) ?? []);
  return (
    <nav aria-label={texts.about} className="border-seam border-t px-4 py-2 lg:px-6">
      <ul className="flex flex-wrap gap-x-6">
        {published.map(({ slug, title }) => (
          <li key={slug} className="min-w-0">
            <Link
              to="/pages/$slug"
              params={{ slug }}
              className="inline-flex min-h-11 min-w-11 items-center underline wrap-anywhere"
            >
              {title}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
