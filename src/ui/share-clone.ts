import type { SpiderData } from "../shared/spider.js";
import { SHARE_FOOTNOTE, type ShareLayout } from "../shared/shareText.js";
import { renderMovesTable } from "./moves-table.js";
import { renderSpiderChart } from "./spider-chart.js";
import { logoDataUrl } from "./share-logo.js";
import { FONT_BODY } from "./radar-fonts.js";

/**
 * Extra styles for the share image, added after the card's own styles.
 * Class selectors only: inside an SVG foreignObject a type selector such as
 * `.window svg` did not apply in the spike, so the radar is centred by its box.
 */
export const SHARE_STYLES = `
  .body { display: flex; justify-content: center; }
  .brand { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 8px 4px 0; }
  .brand .mark { display: flex; align-items: center; gap: 7px; font: 700 15px/1 ${FONT_BODY}; color: #d9661c; white-space: nowrap; }
  .brand img { width: 22px; height: 22px; border-radius: 5px; }
  .brand .facts { text-align: right; font-size: 10px; line-height: 1.4; color: #66716b; }
  .portrait .brand { flex-direction: column; align-items: flex-start; gap: 4px; }
  .portrait .brand .facts { text-align: left; }
`;

const CONTROL_ROLES = ["close", "share", "share-menu", "share-status", "hint", "strip"];

function brandStrip(strip: { facts: string; legal: string }): HTMLElement {
  const brand = document.createElement("div");
  brand.className = "brand";
  brand.dataset["role"] = "brand";
  const mark = document.createElement("span");
  mark.className = "mark";
  const img = document.createElement("img");
  img.src = logoDataUrl();
  img.alt = "";
  mark.append(img, "hoopradar.app");
  const facts = document.createElement("span");
  facts.className = "facts";
  facts.append(strip.facts, document.createElement("br"), strip.legal);
  brand.append(mark, facts);
  return brand;
}

/**
 * A static copy of the pinned card for the share image: no controls, the
 * requested layout, the table at its final numbers, the image footnote and
 * the hoopradar.app strip. The live card is not touched.
 */
export function prepareShareClone(
  slab: HTMLElement,
  data: SpiderData,
  layout: ShareLayout,
  strip: { facts: string; legal: string },
): HTMLElement {
  const c = slab.cloneNode(true) as HTMLElement;
  for (const role of CONTROL_ROLES) c.querySelectorAll(`[data-role="${role}"]`).forEach((el) => el.remove());
  c.querySelectorAll(".close").forEach((el) => el.remove());

  // The image shows the footnote, not the axis detail, so no axis stays highlighted.
  c.querySelector('[data-role="body"]')?.replaceChildren(renderSpiderChart(data));

  // Re-render rather than copy: a count-up or drop-in may be mid-way on the live card.
  const table = c.querySelector('[data-role="table"]');
  if (table) {
    const t = renderMovesTable(data);
    table.replaceChildren(...(t ? [t] : []));
  }

  const foot = c.querySelector('[data-role="foot"]') as HTMLElement | null;
  if (foot) {
    foot.classList.remove("axis");
    foot.hidden = false;
    const note = foot.querySelector(".footnote");
    if (note) note.textContent = SHARE_FOOTNOTE;
  }

  c.classList.remove("landscape", "portrait");
  c.classList.add("pinned", layout === "wide" ? "landscape" : "portrait");
  c.appendChild(brandStrip(strip));
  return c;
}
