import { type ReactElement, useState } from "react";

import { Button } from "./button.tsx";

// The types of Ladle come as sources that do not compile with React 19, so they are not used here.
export default { title: "Button" };

export function Default(): ReactElement {
  const [stitches, setStitches] = useState(0);
  return (
    <main className="flex flex-col items-start gap-4">
      <h1 className="text-2xl font-bold">Button</h1>
      <Button onClick={() => setStitches(stitches + 1)}>Add a stitch</Button>
      <output>Stitches: {stitches}</output>
    </main>
  );
}

export function Disabled(): ReactElement {
  return <Button disabled>Out of yarn</Button>;
}
