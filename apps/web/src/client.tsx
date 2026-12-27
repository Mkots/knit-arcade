import { StartClient } from "@tanstack/react-start/client";
import { StrictMode, startTransition } from "react";
import { hydrateRoot } from "react-dom/client";

import { startBrowserReports } from "./features/error-reports/browser.ts";
import { renewPreferences } from "./features/preferences/preferences.ts";

startBrowserReports(document);
renewPreferences();

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <StartClient />
    </StrictMode>,
  );
});
