import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";
import { z } from "zod";

import { testPartsTexts } from "../../texts/test-parts.ts";
import { readAnswer } from "../app-shell/failure.ts";
import { Section } from "../app-shell/section.tsx";
import { formatsFor } from "../language/formats.ts";
import { useLanguage, useTexts } from "../language/texts.ts";

const answerSchema = z.object({ stitches: z.array(z.number()) });

/** Two sections with a request each, so that one can fail while the other one works. */
export function TestSections(): ReactElement {
  const texts = useTexts(testPartsTexts);
  return (
    <>
      <TestSection title={texts.first} id="first" />
      <TestSection title={texts.second} id="second" />
    </>
  );
}

function TestSection({ title, id }: { readonly title: string; readonly id: string }): ReactElement {
  const texts = useTexts(testPartsTexts);
  const { number } = formatsFor(useLanguage());
  return (
    <Section
      title={title}
      queryKey={["test", id]}
      load={async (signal) =>
        readAnswer(await fetch(`/test/data?section=${id}`, { signal }), answerSchema)
      }
      lines={3}
      isEmpty={({ stitches }) => stitches.length === 0}
      empty={{
        text: texts.empty,
        step: (
          <Link to="/" className="inline-flex min-h-11 items-center underline">
            {texts.emptyStep}
          </Link>
        ),
      }}
    >
      {({ stitches }) => (
        <ul className="min-h-24">
          {stitches.map((count) => (
            <li key={count}>{number(count)}</li>
          ))}
        </ul>
      )}
    </Section>
  );
}
