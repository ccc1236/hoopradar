import { SPIDER_AXES, formatAxisValue } from "../shared/spiderAxes.js";
import type { SpiderData, WindowSlice, SpiderStatKey } from "../shared/spider.js";
import { ARROW_THRESHOLD, axisDelta } from "../shared/verdict.js";
import { FONT_BODY } from "./radar-fonts.js";

const NS = "http://www.w3.org/2000/svg";

const WIDTH = 324;
const HEIGHT = 320;
const CX = 162;
const CY = 162;
const R = 82;

const GRID = "#d2d9ce";
const INK = "#2c3631";
const ACTIVE = "#3b6ea8";
const UP = "#2f7d46";
const DOWN = "#b8473d";

/** Window colours (owner's pick B in the 2026-12-05 radar card design). */
export const WINDOW_COLORS = {
  season: { line: "#9aa69f", fill: "rgba(150,165,155,.14)", text: "#7d8982" },
  L10:    { line: "#e0a030", fill: "rgba(224,160,48,.16)",  text: "#9a6408" },
  L5:     { line: "#2f63a3", fill: "rgba(47,99,163,.26)",   text: "#1f4f8a" },
} as const;

const LINE_STYLE = {
  season: { width: "1.5", dash: "4 3" },
  L10:    { width: "1.6", dash: null },
  L5:     { width: "2.4", dash: null },
} as const;

type WindowSlot = keyof SpiderData["windows"];
const SLOTS: readonly WindowSlot[] = ["season", "L10", "L5"];

function angle(i: number): number {
  return (-90 + (360 / SPIDER_AXES.length) * i) * Math.PI / 180;
}
function point(i: number, r: number): [number, number] {
  const a = angle(i);
  return [CX + r * Math.cos(a), CY + r * Math.sin(a)];
}
function pctOf(slice: WindowSlice, key: SpiderStatKey): number {
  const pct = slice.percentiles[key];
  return typeof pct === "number" && Number.isFinite(pct) ? pct : 0;
}

export function renderSpiderChart(data: SpiderData | null, activeAxisKey?: SpiderStatKey | null): SVGSVGElement {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("width", String(WIDTH));
  svg.setAttribute("height", String(HEIGHT));
  svg.setAttribute("viewBox", `0 0 ${WIDTH} ${HEIGHT}`);
  svg.setAttribute("font-family", FONT_BODY);

  // Gridlines at 25 / 50 / 75 / 100, the 50 ring dashed.
  for (const ring of [25, 50, 75, 100]) {
    const pts: string[] = [];
    for (let i = 0; i < SPIDER_AXES.length; i++) {
      const [x, y] = point(i, R * ring / 100);
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    const poly = document.createElementNS(NS, "polygon");
    poly.setAttribute("points", pts.join(" "));
    poly.setAttribute("fill", "none");
    poly.setAttribute("stroke", GRID);
    poly.setAttribute("stroke-width", ring === 100 ? "1.3" : "1");
    if (ring === 50) poly.setAttribute("stroke-dasharray", "3 3");
    poly.setAttribute("data-role", "gridline");
    svg.appendChild(poly);
  }

  // Spokes
  for (let i = 0; i < SPIDER_AXES.length; i++) {
    const [x, y] = point(i, R);
    const line = document.createElementNS(NS, "line");
    line.setAttribute("x1", String(CX));
    line.setAttribute("y1", String(CY));
    line.setAttribute("x2", x.toFixed(1));
    line.setAttribute("y2", y.toFixed(1));
    const isActive = data !== null && SPIDER_AXES[i]!.key === activeAxisKey;
    line.setAttribute("stroke", isActive ? ACTIVE : GRID);
    line.setAttribute("stroke-width", isActive ? "1.5" : "1");
    line.setAttribute("data-role", "spoke");
    if (isActive) line.setAttribute("data-active", "1");
    svg.appendChild(line);
  }

  if (data === null) {
    const t = document.createElementNS(NS, "text");
    t.setAttribute("x", String(CX));
    t.setAttribute("y", String(CY));
    t.setAttribute("text-anchor", "middle");
    t.setAttribute("fill", "#66716b");
    t.setAttribute("font-size", "12");
    t.setAttribute("data-role", "loading");
    t.textContent = "loading...";
    svg.appendChild(t);
    return svg;
  }

  // Axis hit-areas (data path only): transparent click targets over each spoke.
  for (let i = 0; i < SPIDER_AXES.length; i++) {
    const [hx, hy] = point(i, R + 10);
    const hit = document.createElementNS(NS, "circle");
    hit.setAttribute("cx", hx.toFixed(1));
    hit.setAttribute("cy", hy.toFixed(1));
    hit.setAttribute("r", "26");
    hit.setAttribute("fill", "transparent");
    hit.setAttribute("data-role", "axis-hit");
    hit.setAttribute("data-axis-key", SPIDER_AXES[i]!.key);
    svg.appendChild(hit);
  }

  // Data polygons (Season under L10 under L5)
  for (const slot of SLOTS) {
    const slice = data.windows[slot];
    if (!slice) continue;
    const pts: string[] = [];
    for (let i = 0; i < SPIDER_AXES.length; i++) {
      const [x, y] = point(i, R * pctOf(slice, SPIDER_AXES[i]!.key) / 100);
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    const poly = document.createElementNS(NS, "polygon");
    poly.setAttribute("points", pts.join(" "));
    const c = WINDOW_COLORS[slot];
    const st = LINE_STYLE[slot];
    poly.setAttribute("fill", c.fill);
    poly.setAttribute("stroke", c.line);
    poly.setAttribute("stroke-width", st.width);
    if (st.dash) poly.setAttribute("stroke-dasharray", st.dash);
    poly.setAttribute("stroke-linejoin", "round");
    poly.setAttribute("data-role", "window");
    poly.setAttribute("data-window", slot);
    svg.appendChild(poly);
  }

  // L5 dots
  const l5 = data.windows.L5;
  if (l5) {
    for (let i = 0; i < SPIDER_AXES.length; i++) {
      const [x, y] = point(i, R * pctOf(l5, SPIDER_AXES[i]!.key) / 100);
      const dot = document.createElementNS(NS, "circle");
      dot.setAttribute("cx", x.toFixed(1));
      dot.setAttribute("cy", y.toFixed(1));
      dot.setAttribute("r", "2.8");
      dot.setAttribute("fill", WINDOW_COLORS.L5.line);
      dot.setAttribute("data-role", "l5-dot");
      svg.appendChild(dot);
    }
  }

  // Axis labels (key + move arrow, then 3 raw values stacked below)
  for (let i = 0; i < SPIDER_AXES.length; i++) {
    const axis = SPIDER_AXES[i]!;
    const a = angle(i);
    const sinA = Math.sin(a);
    const verticalBoost = sinA < 0 ? Math.abs(sinA) * 30 : 0;
    const labelRadius = R + 18 + verticalBoost;
    const labelX = CX + labelRadius * Math.cos(a);
    const labelY = CY + labelRadius * Math.sin(a);

    let anchor: "start" | "end" | "middle" = "middle";
    if (Math.cos(a) > 0.3) anchor = "start";
    else if (Math.cos(a) < -0.3) anchor = "end";

    const key = document.createElementNS(NS, "text");
    key.setAttribute("x", labelX.toFixed(1));
    key.setAttribute("y", labelY.toFixed(1));
    key.setAttribute("text-anchor", anchor);
    key.setAttribute("fill", INK);
    key.setAttribute("font-size", "11.5");
    key.setAttribute("font-weight", "700");
    key.setAttribute("data-role", "axis-key");
    key.appendChild(document.createTextNode(axis.label));
    if (axis.key === activeAxisKey) {
      key.setAttribute("fill", ACTIVE);
      key.setAttribute("data-active", "1");
    }
    const d = axisDelta(data, axis.key);
    if (d !== null && Math.abs(d) >= ARROW_THRESHOLD) {
      const arrow = document.createElementNS(NS, "tspan");
      arrow.setAttribute("data-role", "axis-arrow");
      arrow.setAttribute("data-dir", d > 0 ? "up" : "down");
      arrow.setAttribute("fill", d > 0 ? UP : DOWN);
      arrow.setAttribute("font-size", "10");
      arrow.textContent = d > 0 ? " ▲" : " ▼";
      key.appendChild(arrow);
    }
    svg.appendChild(key);

    SLOTS.forEach((slot, idx) => {
      const slice: WindowSlice | null = data.windows[slot];
      const raw = slice?.values[axis.key];
      const t = document.createElementNS(NS, "text");
      t.setAttribute("x", labelX.toFixed(1));
      t.setAttribute("y", (labelY + 12 + idx * 11).toFixed(1));
      t.setAttribute("text-anchor", anchor);
      t.setAttribute("fill", WINDOW_COLORS[slot].text);
      t.setAttribute("font-size", "10.5");
      t.setAttribute("font-weight", slot === "L5" ? "700" : "400");
      t.setAttribute("data-role", "axis-value");
      t.setAttribute("data-window", slot);
      t.textContent = formatAxisValue(axis.key, raw ?? null);
      svg.appendChild(t);
    });
  }

  return svg;
}
