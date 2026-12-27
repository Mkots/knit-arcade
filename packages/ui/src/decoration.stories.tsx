import type { ReactElement } from "react";

import { KnittedBand } from "./knitted-band.tsx";
import { Parallax } from "./parallax.tsx";
import { YarnLine } from "./yarn-line.tsx";

export default { title: "Decoration" };

export function Decorations(): ReactElement {
  return (
    <main className="flex flex-col gap-8">
      <h1 className="text-2xl font-bold">Decorations</h1>
      <KnittedBand />
      <p className="stitched lift bg-linen rounded-patch shadow-patch p-6">
        A card with a stitched edge, which rises under the pointer
      </p>
      <YarnLine />
      <div className="bg-linen rounded-patch overflow-clip p-8">
        <Parallax>
          <div className="bg-berry size-24 rounded-full" />
        </Parallax>
      </div>
    </main>
  );
}
