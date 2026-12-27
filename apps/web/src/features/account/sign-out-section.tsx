import { Button } from "@knit-arcade/ui";
import { useMutation } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { z } from "zod";

import { askPlatform } from "../gateway/ask-platform.ts";
import { describeFailure } from "./describe-failure.ts";
import { changePlayer } from "./player-change.ts";
import { texts } from "./texts.en.ts";

const { signOut } = texts;

export function SignOutSection(): ReactElement {
  const { mutate, error, isPending, isSuccess } = useMutation({
    mutationFn: (everywhere: boolean) =>
      askPlatform("/auth/sign-out", {
        method: "POST",
        body: { everywhere },
        schema: z.undefined(),
      }),
    onSuccess: () => changePlayer("/"),
  });
  const isBusy = isPending || isSuccess;
  return (
    <div className="flex flex-col items-start gap-4">
      {error !== null && (
        <p role="alert" className="text-berry-deep font-bold">
          {describeFailure(error).form}
        </p>
      )}
      <Button disabled={isBusy} onClick={() => mutate(false)}>
        {signOut.here}
      </Button>
      <Button disabled={isBusy} onClick={() => mutate(true)} aria-describedby="sign-out-everywhere">
        {signOut.everywhere}
      </Button>
      <p id="sign-out-everywhere" className="text-bark text-sm">
        {signOut.explanation}
      </p>
    </div>
  );
}
