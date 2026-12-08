/** The HoopRadar logo, copied verbatim from `site/favicon.svg` (a test keeps them identical). */
export const LOGO_SVG = "<svg width=\"128\" height=\"128\" viewBox=\"0 0 128 128\" xmlns=\"http://www.w3.org/2000/svg\">\n  <defs>\n    <radialGradient id=\"bluemoon\" cx=\"50%\" cy=\"38%\" r=\"68%\">\n      <stop offset=\"0%\" stop-color=\"#4A6E84\"/>\n      <stop offset=\"60%\" stop-color=\"#2D4A5B\"/>\n      <stop offset=\"100%\" stop-color=\"#1F3645\"/>\n    </radialGradient>\n  </defs>\n  <rect width=\"128\" height=\"128\" rx=\"24\" fill=\"url(#bluemoon)\"/>\n  <path d=\"M 24 80 Q 64 -18 104 80\" stroke=\"white\" stroke-width=\"4\" stroke-linecap=\"round\" fill=\"none\"/>\n  <circle cx=\"64\" cy=\"16\" r=\"5\" fill=\"white\"/>\n  <circle cx=\"64\" cy=\"96\" r=\"7\" fill=\"none\" stroke=\"white\" stroke-width=\"3\"/>\n  <line x1=\"48\" y1=\"108\" x2=\"80\" y2=\"108\" stroke=\"white\" stroke-width=\"4\" stroke-linecap=\"round\"/>\n</svg>\n";

/** The logo as an image URL that works inside an SVG snapshot. */
export function logoDataUrl(): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(LOGO_SVG)}`;
}
