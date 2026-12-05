/** Hover preview width (portrait). */
export const PORTRAIT_WIDTH = 352;
/** Pinned card width (landscape). */
export const LANDSCAPE_WIDTH = 660;
/** Minimum gap kept between the card and the window edge. */
export const EDGE_MARGIN = 8;

export interface Placement {
  layout: "landscape" | "portrait";
  left: number;
}

/**
 * Where the pinned card goes, in viewport pixels. `cardLeft` is the portrait
 * card's left edge. Grow right if it fits, else grow left keeping the portrait
 * card's right edge, else stay portrait.
 */
export function pinnedPlacement(cardLeft: number, viewportWidth: number): Placement {
  if (cardLeft + LANDSCAPE_WIDTH <= viewportWidth - EDGE_MARGIN) return { layout: "landscape", left: cardLeft };
  const leftward = cardLeft + PORTRAIT_WIDTH - LANDSCAPE_WIDTH;
  if (leftward >= EDGE_MARGIN) return { layout: "landscape", left: leftward };
  return { layout: "portrait", left: cardLeft };
}
