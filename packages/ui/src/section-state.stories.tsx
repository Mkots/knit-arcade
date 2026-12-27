import type { ReactElement } from "react";

import { Button } from "./button.tsx";
import { SectionState } from "./section-state.tsx";
import { Skeleton } from "./skeleton.tsx";

export default { title: "Section" };

export function States(): ReactElement {
  return (
    <main className="flex flex-col gap-8">
      <h1 className="text-2xl font-bold">States of a section</h1>
      <SectionState mood="thinking" text="Loading">
        <Skeleton lines={3} />
      </SectionState>
      <SectionState mood="sleeping" text="There is no scarf yet." />
      <SectionState mood="sad" text="The scarfs are not there at the moment.">
        <Button>Try again</Button>
      </SectionState>
    </main>
  );
}
