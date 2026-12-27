import { StartClient } from "@tanstack/react-start/client";
import { StrictMode, startTransition } from "react";
import { hydrateRoot } from "react-dom/client";

import { watchPlayer } from "./features/account/player-change.ts";
import { startBrowserReports } from "./features/error-reports/browser.ts";
import { renewPreferences } from "./features/preferences/preferences.ts";
import { measureVisit } from "./features/web-vitals/measure.ts";

startBrowserReports(document);
renewPreferences();
watchPlayer();
measureVisit();

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <StartClient />
    </StrictMode>,
  );
});
