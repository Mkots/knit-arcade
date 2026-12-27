import { Button } from "@knit-arcade/ui";
import type { ComponentProps, ReactElement } from "react";

import { CONNECTION_ID, useIsOnline } from "./connection.tsx";

/** A button for an action that needs the backend. Without a connection it does nothing, and names the message that says why. */
export function ActionButton({ onClick, ...props }: ComponentProps<typeof Button>): ReactElement {
  const isOnline = useIsOnline();
  if (isOnline) return <Button onClick={onClick} {...props} />;
  return (
    <Button
      {...props}
      aria-disabled="true"
      aria-describedby={CONNECTION_ID}
      // The button may belong to a form.
      onClick={(event) => event.preventDefault()}
    />
  );
}
