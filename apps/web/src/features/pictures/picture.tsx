import type { PublicPicture } from "@knit-arcade/contracts";
import type { ComponentProps, ReactElement } from "react";

interface PictureProps extends Pick<ComponentProps<"img">, "className" | "loading"> {
  readonly picture: PublicPicture;
}

/**
 * A picture of the content. The width decides and not the density of the screen, because most phones have so many pixels
 * that they would load the large one.
 */
// [impl:content-management/fr-023#1]
export function Picture({
  picture: { url, width, height, alt, small },
  ...attributes
}: PictureProps): ReactElement {
  return (
    <picture className="contents">
      {small !== undefined && (
        <source
          media="(max-width: 639px)"
          srcSet={small.url}
          width={small.width}
          height={small.height}
        />
      )}
      <img src={url} width={width} height={height} alt={alt ?? ""} {...attributes} />
    </picture>
  );
}
