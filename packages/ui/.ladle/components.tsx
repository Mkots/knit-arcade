import { type PropsWithChildren, type ReactNode, useEffect } from "react";

import "../src/theme.css";

interface ProviderProps extends PropsWithChildren {
  /** The button for the theme in the toolbar of Ladle changes it. */
  readonly globalState: { readonly theme: "light" | "dark" | "auto" };
}

// Ladle only finds constants here.
export const Provider = ({ children, globalState: { theme } }: ProviderProps): ReactNode => {
  useEffect(() => {
    if (theme === "auto") delete document.documentElement.dataset["theme"];
    else document.documentElement.dataset["theme"] = theme;
  }, [theme]);
  return children;
};
