import { SPIDER_AXES, formatAxisValue } from "../shared/spiderAxes.js";
import type { SpiderData, SpiderStatKey, WindowSlice } from "../shared/spider.js";
import { movesFor } from "../shared/verdict.js";

/** Longest a change bar grows on either side of the centre line, in px. */
const BAR_MAX = 26;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (className) e.className = className;
  return e;
}

function valueText(slice: WindowSlice | null, key: SpiderStatKey): string {
  return slice ? formatAxisValue(key, slice.values[key] ?? null) : "-";
}

/**
 * "Biggest moves" table for the pinned radar card: the largest percentile
 * changes against Season, with Season / L10 / L5 values and a signed bar.
 * Null when there is nothing to compare.
 */
export function renderMovesTable(data: SpiderData): HTMLTableElement | null {
  const result = movesFor(data);
  if (!result) return null;
  const { season, L10, L5 } = data.windows;
  const withL5 = result.compare === "L5";

  const table = el("table");
  table.dataset["role"] = "moves";
  const head = el("tr");
  const headers = ["Biggest moves", "Szn", "L10", ...(withL5 ? ["L5"] : []), `${result.compare} vs Szn`];
  for (const h of headers) head.appendChild(el("th", h));
  table.appendChild(el("thead")).appendChild(head);

  const body = el("tbody");
  for (const { key, delta } of result.moves) {
    const tr = el("tr");
    tr.dataset["role"] = "move";
    tr.dataset["key"] = key;
    tr.appendChild(el("td", SPIDER_AXES.find((a) => a.key === key)?.label ?? key));
    tr.appendChild(el("td", valueText(season, key)));
    tr.appendChild(el("td", valueText(L10, key), "l10"));
    if (withL5) tr.appendChild(el("td", valueText(L5, key), "l5"));

    const side = delta > 0 ? "p" : "m";
    const bar = el("div", undefined, "bar");
    const fill = el("i", undefined, side);
    fill.style.width = `${Math.min(BAR_MAX, Math.round(Math.abs(delta) * 1.1 * 10) / 10)}px`;
    const shown = Math.round(delta);
    const label = el("b", `${shown > 0 ? "+" : ""}${shown}`, side);
    label.dataset["v"] = String(shown);
    bar.append(fill, label);
    const cell = el("td", undefined, "barcell");
    cell.appendChild(bar);
    tr.appendChild(cell);
    body.appendChild(tr);
  }
  table.appendChild(body);
  return table;
}
