import { Link, type LinkComponentProps } from "@tanstack/react-router";
import type { ReactElement } from "react";

/** A link to a place that the backend names. The contract only allows paths of this application. */
export function PlatformLink({
  path,
  ...props
}: Pick<LinkComponentProps, "className" | "children" | "aria-describedby"> & {
  readonly path: string;
}): ReactElement {
  return <Link to={path} {...props} />;
}
