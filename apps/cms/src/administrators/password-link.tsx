"use client";

import { z } from "zod";

export const linkSchema = z.object({ link: z.url() });

/** The only place where a link is ever shown. It is gone as soon as the page is left. */
export function PasswordLink({ link }: { readonly link: string }) {
  return (
    <div>
      <label>
        Link for the password
        <input
          readOnly
          type="text"
          value={link}
          style={{ width: "100%" }}
          onFocus={(event) => event.currentTarget.select()}
        />
      </label>
      <p>
        Hand it over on a safe way. It works once and for 24 hours, and is not shown again. Open it
        where nobody is signed in to the CMS.
      </p>
    </div>
  );
}
