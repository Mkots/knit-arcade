import { BUTTON_LOOK } from "@knit-arcade/ui";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { guestProfileTexts } from "../../texts/player-profile.ts";
import { useTexts } from "../language/texts.ts";

const BACK = { to: "/profile" };

/** What a profile offers, for somebody who has none. */
// [impl:player-profile/fr-018#1]
export function GuestProfile(): ReactElement {
  const texts = useTexts(guestProfileTexts);
  return (
    <div className="rounded-patch bg-linen shadow-patch flex max-w-2xl flex-col gap-6 px-6 py-8">
      <p>{texts.intro}</p>
      <section aria-labelledby="profile-offers" className="flex flex-col gap-3">
        <h2 id="profile-offers" className="text-xl font-bold">
          {texts.offers}
        </h2>
        <ul className="flex list-disc flex-col gap-2 pl-6">
          <li>{texts.look}</li>
          <li>{texts.results}</li>
          <li>{texts.history}</li>
        </ul>
      </section>
      <div className="flex flex-wrap items-center gap-6">
        <Link to="/register" search={BACK} className={BUTTON_LOOK}>
          {texts.register}
        </Link>
        <Link to="/sign-in" search={BACK} className="inline-flex min-h-11 items-center underline">
          {texts.signIn}
        </Link>
      </div>
    </div>
  );
}
