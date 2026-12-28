"use client";

import { Button } from "@payloadcms/ui";
import { useState } from "react";

/** The only place where the value of a token is ever shown. It is gone as soon as the page is left. */
export function TokenValue({ value }: { readonly value: string }) {
  const [result, setResult] = useState("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setResult("Copied");
    } catch {
      setResult("The browser does not allow to copy. Select the value and copy it yourself.");
    }
  };
  return (
    <section aria-label="New token">
      <p>The token is created. Copy it now, because it cannot be shown again.</p>
      <label style={{ width: "100%" }}>
        Value of the token
        <input
          readOnly
          type="text"
          value={value}
          style={{ width: "100%" }}
          onFocus={(event) => event.currentTarget.select()}
        />
      </label>
      <Button buttonStyle="secondary" onClick={() => void copy()}>
        Copy the token
      </Button>
      <p>{result}</p>
    </section>
  );
}
