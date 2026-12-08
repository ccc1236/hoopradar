/** Font stacks for the radar card. Prefixed family names cannot clash with fonts Yahoo loads. */
export const FONT_BODY = "'HoopRadar Barlow', Barlow, system-ui, sans-serif";
export const FONT_DISPLAY = "'HoopRadar Barlow Condensed', 'Barlow Condensed', 'Arial Narrow', sans-serif";

const STYLE_ID = "hoopradar-fonts";

export const RADAR_FACES: ReadonlyArray<{ family: string; weight: number; file: string }> = [
  { family: "HoopRadar Barlow", weight: 400, file: "barlow-latin-400-normal.woff2" },
  { family: "HoopRadar Barlow", weight: 500, file: "barlow-latin-500-normal.woff2" },
  { family: "HoopRadar Barlow", weight: 600, file: "barlow-latin-600-normal.woff2" },
  { family: "HoopRadar Barlow", weight: 700, file: "barlow-latin-700-normal.woff2" },
  { family: "HoopRadar Barlow Condensed", weight: 700, file: "barlow-condensed-latin-700-normal.woff2" },
  { family: "HoopRadar Barlow Condensed", weight: 800, file: "barlow-condensed-latin-800-normal.woff2" },
];

/**
 * Declares the bundled Barlow faces once in the page's document. Chrome
 * ignores @font-face inside a shadow root, so the card's shadow DOM cannot
 * declare them itself. No-op outside an extension context.
 */
export function ensureRadarFonts(doc: Document = document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const getURL = (globalThis as { chrome?: { runtime?: { getURL?: (p: string) => string } } }).chrome?.runtime?.getURL;
  if (typeof getURL !== "function") return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = RADAR_FACES.map((f) =>
    `@font-face { font-family: '${f.family}'; font-style: normal; font-weight: ${f.weight}; font-display: swap; ` +
    `src: url("${getURL(`public/fonts/${f.file}`)}") format("woff2"); }`,
  ).join("\n");
  doc.head.appendChild(style);
}
