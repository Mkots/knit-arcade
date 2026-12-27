import { Link } from "@tanstack/react-router";
import type { MouseEventHandler, ReactElement } from "react";

import { destinationTexts } from "../../texts/shell.ts";
import { useTexts } from "../language/texts.ts";
import type { Destination } from "./destinations.ts";

interface DestinationLinkProps {
  readonly destination: Destination;
  readonly className: string;
  readonly nameClassName?: string;
  readonly onFollow?: MouseEventHandler<HTMLElement>;
}

/** The link of the current part has a filled symbol and a line, in addition to its `aria-current`. */
export function DestinationLink({
  destination: { id, to, Symbol },
  className,
  nameClassName = "",
  onFollow,
}: DestinationLinkProps): ReactElement {
  const names = useTexts(destinationTexts);
  return (
    <Link
      to={to}
      onClick={onFollow}
      activeOptions={{ exact: to === "/", includeSearch: false }}
      className={`aria-[current=page]:border-berry aria-[current=page]:text-berry border-transparent ${className}`}
    >
      <Symbol />
      <span className={nameClassName}>{names[id]}</span>
    </Link>
  );
}
