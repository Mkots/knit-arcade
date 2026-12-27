import type { EditorialPage } from "@knit-arcade/contracts";
import type { ReactElement } from "react";

import { PlatformLink } from "../lobby/platform-link.tsx";

type Block = EditorialPage["blocks"][number];
type Content = Extract<Block, { kind: "paragraph" }>["content"];

const LINK_LOOK = "underline";

/** The text of the editors. Everything becomes an element of this list, and nothing in it is ever HTML. */
export function PageText({ blocks }: Pick<EditorialPage, "blocks">): ReactElement {
  return (
    <div className="flex max-w-[70ch] flex-col gap-4">
      {/* The text does not change while it is open, so its places are good keys. */}
      {[...blocks.entries()].map(([place, block]) => (
        <PageBlock key={place} block={block} />
      ))}
    </div>
  );
}

function PageBlock({ block }: { readonly block: Block }): ReactElement {
  switch (block.kind) {
    case "heading": {
      const Heading = block.level === 2 ? "h2" : "h3";
      return (
        <Heading className={`mt-4 font-bold ${block.level === 2 ? "text-2xl" : "text-xl"}`}>
          <Pieces content={block.content} />
        </Heading>
      );
    }
    case "paragraph":
      return (
        <p>
          <Pieces content={block.content} />
        </p>
      );
    case "list": {
      const List = block.ordered ? "ol" : "ul";
      return (
        <List
          className={`ml-6 flex flex-col gap-2 ${block.ordered ? "list-decimal" : "list-disc"}`}
        >
          {[...block.items.entries()].map(([place, item]) => (
            <li key={place}>
              <Pieces content={item} />
            </li>
          ))}
        </List>
      );
    }
    case "picture": {
      const { url, width, height, alt } = block.picture;
      return (
        <img
          src={url}
          width={width}
          height={height}
          alt={alt ?? ""}
          loading="lazy"
          className="rounded-patch bg-season-soft h-auto max-w-full"
        />
      );
    }
  }
}

function Pieces({ content }: { readonly content: Content }): ReactElement {
  return (
    <>
      {[...content.entries()].map(([place, piece]) => (
        <Piece key={place} piece={piece} />
      ))}
    </>
  );
}

function Piece({ piece }: { readonly piece: Content[number] }): ReactElement {
  const { text, bold = false, italic = false, path, href } = piece;
  const slanted = italic ? <em>{text}</em> : text;
  const words = bold ? <strong>{slanted}</strong> : <>{slanted}</>;
  if (path !== undefined) {
    return (
      <PlatformLink path={path} className={LINK_LOOK}>
        {words}
      </PlatformLink>
    );
  }
  if (href === undefined) return words;
  return (
    <a href={href} rel="noopener" className={LINK_LOOK}>
      {words}
    </a>
  );
}
