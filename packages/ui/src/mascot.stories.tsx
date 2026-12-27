import type { ReactElement } from "react";

import { Mascot } from "./mascot.tsx";

export default { title: "Mascot" };

const MOODS = ["happy", "sad", "thinking", "sleeping", "cheering"] as const;

export function Moods(): ReactElement {
  return (
    <main className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Purl</h1>
      {(["light", "dark"] as const).map((theme) => (
        <div key={theme} data-theme={theme} className="bg-wool text-ink flex flex-wrap gap-4 p-4">
          {MOODS.map((mood) => (
            <figure key={mood}>
              <Mascot mood={mood} />
              <figcaption>{mood}</figcaption>
            </figure>
          ))}
        </div>
      ))}
    </main>
  );
}
