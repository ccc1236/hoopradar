import { RADAR_FACES } from "./radar-fonts.js";
import { RADAR_STYLES } from "./spider-tooltip.js";
import { SHARE_STYLES } from "./share-clone.js";

const XHTML = "http://www.w3.org/1999/xhtml";
const SVG = "http://www.w3.org/2000/svg";

let fontCss: Promise<string> | null = null;

/** Test hook: forget the cached font CSS. */
export function resetFontCacheForTests(): void {
  fontCss = null;
}

function base64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/**
 * The card's Barlow faces as @font-face rules with data URLs. An SVG image
 * cannot load chrome-extension:// fonts, so the snapshot must carry them.
 * Fetched once per page.
 */
export function embeddedFontCss(fetchImpl: typeof fetch = fetch): Promise<string> {
  if (!fontCss) {
    fontCss = Promise.all(
      RADAR_FACES.map(async (f) => {
        const res = await fetchImpl(chrome.runtime.getURL(`public/fonts/${f.file}`));
        if (!res.ok) throw new Error(`font ${f.file}: ${res.status}`);
        const data = base64(await res.arrayBuffer());
        return `@font-face { font-family: '${f.family}'; font-style: normal; font-weight: ${f.weight}; src: url(data:font/woff2;base64,${data}) format("woff2"); }`;
      }),
    ).then((rules) => rules.join("\n"));
    fontCss.catch(() => { fontCss = null; });
  }
  return fontCss;
}

/** Card size in CSS pixels, measured off-screen with the card's real styles. */
function measure(clone: HTMLElement): { width: number; height: number } {
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-10000px;top:0;";
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = RADAR_STYLES + SHARE_STYLES;
  root.append(style, clone);
  document.body.appendChild(host);
  const size = { width: Math.ceil(clone.offsetWidth), height: Math.ceil(clone.offsetHeight) };
  host.remove();
  return size;
}

/** Draws a prepared card clone to a PNG at `scale` times its CSS size. */
export async function renderSharePng(clone: HTMLElement, scale = 2): Promise<Blob> {
  const fonts = await embeddedFontCss();
  const { width, height } = measure(clone);

  // Build with DOM nodes and let XMLSerializer escape the CSS and text.
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  const fo = document.createElementNS(SVG, "foreignObject");
  fo.setAttribute("width", "100%");
  fo.setAttribute("height", "100%");
  const wrap = document.createElementNS(XHTML, "div");
  const style = document.createElementNS(XHTML, "style");
  style.textContent = fonts + RADAR_STYLES + SHARE_STYLES;
  wrap.append(style, clone);
  fo.appendChild(wrap);
  svg.appendChild(fo);

  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
  await img.decode();

  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unavailable");
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("image encoding failed");
  return blob;
}
