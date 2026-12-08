import { renderSpiderChart, WINDOW_COLORS } from "./spider-chart.js";
import { renderMovesTable } from "./moves-table.js";
import { ensureRadarFonts, FONT_BODY, FONT_DISPLAY } from "./radar-fonts.js";
import { pinnedPlacement, PORTRAIT_WIDTH, LANDSCAPE_WIDTH } from "./radarPlacement.js";
import { dropInRows, fadeOutAndRemove, glideToPinned } from "./radar-glide.js";
import { SPIDER_AXES, formatAxisValue } from "../shared/spiderAxes.js";
import { lastPlayedText } from "../shared/lastPlayed.js";
import { updatedText } from "../pages/statusText.js";
import { computeVerdict, movesFor } from "../shared/verdict.js";
import { shareAsOf, shareFilename, shareStripText, type ShareLayout } from "../shared/shareText.js";
import { prepareShareClone } from "./share-clone.js";
import { renderSharePng } from "./share-render.js";
import { copyPng, savePng } from "./share-actions.js";
import { yahooPosition } from "../content/yahoo.js";
import type {
  GetSpiderDataRequest,
  GetSpiderDataResponse,
  SpiderData,
  SpiderStatKey,
} from "../shared/spider.js";
import type { PerModeKey, WindowKey } from "../shared/types.js";

const HOVER_DELAY_MS = 300;
const HOST_CLASS = "hoopradar-spider-host";
const HINT_TEXT = "Click the name to pin and see the biggest moves";
const FOOTNOTE_TEXT = "Bar and number: change in league percentile. TO counts as better when lower. Click an axis for its rank.";
const STRIP_EMPTY_TEXT = "Click an axis to see rank and league average.";
const SHARE_STATUS_MS = 1800;
const SHARE_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4M7 9l5-5 5 5M5 14v5h14v-5"/></svg>';
const SHARE_ACTIONS: ReadonlyArray<{ action: string; label: string; kind: "copy" | "save"; layout: ShareLayout }> = [
  { action: "copy-wide", label: "Copy wide", kind: "copy", layout: "wide" },
  { action: "copy-tall", label: "Copy tall", kind: "copy", layout: "tall" },
  { action: "save-wide", label: "Save wide", kind: "save", layout: "wide" },
  { action: "save-tall", label: "Save tall", kind: "save", layout: "tall" },
];

/** Sage slab look (see the 2026-12-05 radar card design). */
export const RADAR_STYLES = `
  :host { position: absolute; z-index: 2147483600; text-align: left; }
  .slab {
    position: relative; width: ${PORTRAIT_WIDTH}px; box-sizing: border-box; padding: 10px; border-radius: 16px;
    background: linear-gradient(160deg, #eef1eb, #c9d0c6 55%, #e3e7e0);
    box-shadow: 0 14px 34px rgba(30,40,35,.25), inset 0 0 0 1px rgba(0,0,0,.14);
    color: #2c3631; font: 13px/1.4 ${FONT_BODY};
  }
  .slab.pinned.landscape { width: ${LANDSCAPE_WIDTH}px; }
  .plate { position: relative; background: #2c3631; color: #edf0ea; border-radius: 8px; padding: 10px 40px 11px 14px; margin-bottom: 8px; }
  .sub { font-size: 10px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: #a9b4ad; }
  .name { font: 800 27px/1 ${FONT_DISPLAY}; margin-top: 3px; letter-spacing: -.005em; }
  .last-played { color: #f0c35a; font-size: 11px; margin-top: 4px; }
  .close { position: absolute; top: 6px; right: 10px; background: none; border: none; color: #a9b4ad; font-size: 18px; line-height: 1; cursor: pointer; padding: 2px; }
  .share { position: absolute; top: 7px; right: 34px; background: none; border: none; color: #a9b4ad; line-height: 0; cursor: pointer; padding: 3px; }
  .share:hover, .close:hover { color: #edf0ea; }
  .share-status { position: absolute; top: 9px; right: 36px; font-size: 10px; font-weight: 700; letter-spacing: .06em; color: #f0c35a; white-space: nowrap; }
  .share-menu { position: absolute; top: 30px; right: 26px; z-index: 2; min-width: 120px; padding: 4px 0; border-radius: 8px;
    background: #f6f8f3; border: 1px solid #d2d9ce; box-shadow: 0 8px 20px rgba(30,40,35,.25); }
  .share-menu button { display: block; width: 100%; padding: 7px 14px; border: none; background: none; text-align: left;
    font: 600 12.5px/1.2 ${FONT_BODY}; color: #2c3631; cursor: pointer; }
  .share-menu button:hover { background: #e6e9e4; }
  .card { border: 4px solid #3b6ea8; border-radius: 10px; overflow: hidden; background: #f6f8f3;
    display: grid; grid-template-columns: 1fr; grid-template-areas: "verdict" "window"; }
  .pinned.portrait .card { grid-template-areas: "verdict" "window" "table" "foot"; }
  .pinned.landscape .card { grid-template-columns: 324px 1fr; grid-template-rows: auto 1fr auto; grid-template-areas: "window verdict" "window table" "window foot"; }
  .pinned.landscape .verdict, .pinned.landscape .table, .pinned.landscape .foot { border-left: 1px solid #d2d9ce; }

  .verdict { grid-area: verdict; display: flex; align-items: center; gap: 10px; padding: 10px 12px; min-height: 40px;
    background: #e6e9e4; border-bottom: 2px solid #3b6ea8; }
  .verdict[hidden] { display: none; }
  .verdict .grade { flex: none; display: grid; place-items: center; width: 46px; height: 40px; border-radius: 6px; background: #66716b; color: #fff; }
  .verdict .grade .a { font: 800 15px/1 ${FONT_DISPLAY}; white-space: nowrap; }
  .verdict .grade .b { font-size: 9px; font-weight: 700; letter-spacing: .06em; opacity: .9; }
  .verdict .big { font: 800 20px/1 ${FONT_DISPLAY}; text-transform: uppercase; letter-spacing: .02em; color: #3f4a45; white-space: nowrap; }
  .verdict .small { font-size: 11.5px; color: #4c5752; margin-top: 2px; }
  .verdict[data-kind="up"] { background: #dcefe0; }
  .verdict[data-kind="up"] .grade { background: #2f7d46; }
  .verdict[data-kind="up"] .big { color: #1f5a33; }
  .verdict[data-kind="cool"] { background: #f6dedb; }
  .verdict[data-kind="cool"] .grade { background: #b8473d; }
  .verdict[data-kind="cool"] .big { color: #8a2f27; }

  .window { grid-area: window; background: radial-gradient(circle at 50% 46%, #fbfcf9, #edf0ea 70%); }
  .body svg { display: block; margin: 0 auto; }
  .legend { display: flex; justify-content: center; gap: 14px; padding: 0 0 8px; font-size: 11px; color: #66716b; }
  .legend span { display: flex; align-items: center; gap: 5px; }
  .legend i { width: 14px; height: 10px; border-radius: 2px; display: inline-block; box-sizing: border-box; }
  .legend .s { border: 2px dashed ${WINDOW_COLORS.season.line}; }
  .legend .t { background: ${WINDOW_COLORS.L10.line}; }
  .legend .g { background: ${WINDOW_COLORS.L5.line}; }
  .legend [data-dim="1"] { opacity: 0.35; }
  .hint { text-align: center; font-size: 11px; color: #66716b; padding: 0 0 9px; }
  .msg { padding: 30px 16px 26px; text-align: center; color: #4c5752; font-size: 12px; }

  .table { grid-area: table; }
  .table table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  .table th { font-size: 9.5px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: #66716b; text-align: right; padding: 7px 6px 5px 0; }
  .table th:first-child { text-align: left; padding-left: 12px; }
  .table th:last-child { text-align: center; padding: 7px 12px 5px 4px; }
  .table td { padding: 6px 6px 6px 0; border-top: 1px solid #e0e5dc; text-align: right; font-variant-numeric: tabular-nums; color: #66716b; }
  .table td:first-child { text-align: left; padding-left: 12px; color: #2c3631; font-weight: 700; }
  .table td.l10 { color: ${WINDOW_COLORS.L10.text}; }
  .table td.l5 { color: ${WINDOW_COLORS.L5.text}; font-weight: 700; }
  .table td.barcell { padding-left: 4px; padding-right: 12px; }
  .bar { position: relative; width: 104px; height: 10px; margin: 0 auto; }
  .bar::before { content: ""; position: absolute; left: 50%; top: -3px; bottom: -3px; width: 1px; background: #b8c2b3; }
  .bar i { position: absolute; top: 0; height: 10px; border-radius: 2px; }
  .bar i.p { left: 50%; background: #4f9a63; }
  .bar i.m { right: 50%; background: #c45a4f; }
  .bar b { position: absolute; top: -1px; font-size: 10px; line-height: 12px; }
  .bar b.p { right: -2px; color: #2f7d46; }
  .bar b.m { left: -2px; color: #b8473d; }

  .foot { grid-area: foot; border-top: 1px solid #d2d9ce; }
  .footnote { font-size: 10.5px; color: #66716b; padding: 6px 12px 9px; }
  .strip { padding: 8px 12px 10px; }
  .strip.empty { display: none; }
  .foot.axis .footnote { display: none; }
  .strip .stat { font-size: 13px; font-weight: 700; margin-bottom: 6px; }
  .strip .stat .ctx { color: #66716b; font-weight: 400; }
  .strip .grid { display: flex; gap: 14px; font-size: 13px; }
  .strip .lbl { color: #66716b; font-size: 11px; }
  .strip .val { font-weight: 700; }
  .strip .you { color: ${WINDOW_COLORS.L5.text}; }
  [data-role="loading"] { animation: hoopradar-pulse 1.1s ease-in-out infinite; }
  @keyframes hoopradar-pulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 1; } }
`;

export interface SpiderTooltipDeps {
  table: HTMLTableElement;
  send: (req: GetSpiderDataRequest) => Promise<GetSpiderDataResponse>;
  getPerMode: () => PerModeKey;
  getWindow: () => WindowKey;
  /**
   * Elements whose clicks should NOT dismiss a pinned card. Use this to
   * exclude UI surfaces the user is allowed to interact with while the
   * tooltip stays pinned (e.g. the filter bar's dropdowns).
   */
  safeAreas?: readonly Element[];
  /** Share image plumbing; tests inject fakes. */
  share?: {
    render: (clone: HTMLElement) => Promise<Blob>;
    copy: (blob: Promise<Blob>) => Promise<void>;
    save: (blob: Blob, filename: string) => void;
  };
}

export interface SpiderTooltipHandle {
  teardown: () => void;
  onPerModeChange: () => void;
  onWindowChange: () => void;
}

interface OpenCard {
  host: HTMLDivElement;
  yahooId: string;
  pinned: boolean;
  /** Left edge of the portrait preview, page coordinates. */
  portraitLeft: number;
  /** Yahoo's positions for the hovered row, or null. */
  position: string | null;
}

export function createSpiderTooltipController(deps: SpiderTooltipDeps): SpiderTooltipHandle {
  const { table } = deps;
  let openCard: OpenCard | null = null;
  let hoverTimer: ReturnType<typeof setTimeout> | null = null;
  let hoveredAnchor: HTMLAnchorElement | null = null;
  let activeAxisKey: SpiderStatKey | null = null;
  let currentData: SpiderData | null = null;
  let renderedAt = 0;
  let shareStatusTimer: ReturnType<typeof setTimeout> | null = null;
  const share = deps.share ?? { render: renderSharePng, copy: copyPng, save: savePng };

  function dismiss(): void {
    if (openCard) {
      // Clear first so a new card can mount while this one fades out.
      const { host: old, pinned } = openCard;
      openCard = null;
      // Only a pinned card fades; hover previews go at once so scanning stays quick.
      if (pinned) void fadeOutAndRemove(old);
      else old.remove();
    }
    activeAxisKey = null;
    currentData = null;
    if (shareStatusTimer !== null) { clearTimeout(shareStatusTimer); shareStatusTimer = null; }
  }

  /** Share icon in the plate, on a pinned card with data only (spec). */
  function addShareIcon(): void {
    if (!openCard?.pinned || !currentData || q('[data-role="share"]')) return;
    const plate = q('[data-role="plate"]');
    if (!plate) return;
    const btn = document.createElement("button");
    btn.className = "share";
    btn.dataset["role"] = "share";
    btn.setAttribute("aria-label", "Share image");
    btn.innerHTML = SHARE_ICON;
    btn.addEventListener("click", toggleShareMenu);
    plate.insertBefore(btn, q('[data-role="close"]'));
  }

  function removeShare(): void {
    for (const role of ["share", "share-menu", "share-status"]) q(`[data-role="${role}"]`)?.remove();
  }

  function closeShareMenu(): boolean {
    const menu = q('[data-role="share-menu"]');
    menu?.remove();
    return menu !== null;
  }

  function toggleShareMenu(): void {
    if (closeShareMenu() || !currentData) return;
    const plate = q('[data-role="plate"]');
    if (!plate) return;
    // Nothing to compare means no wide layout, so only the tall actions.
    const wideOk = movesFor(currentData) !== null;
    const menu = document.createElement("div");
    menu.className = "share-menu";
    menu.dataset["role"] = "share-menu";
    for (const a of SHARE_ACTIONS) {
      if (a.layout === "wide" && !wideOk) continue;
      const item = document.createElement("button");
      item.dataset["action"] = a.action;
      item.textContent = a.label;
      item.addEventListener("click", () => {
        closeShareMenu();
        void runShare(a.kind, a.layout);
      });
      menu.appendChild(item);
    }
    plate.appendChild(menu);
  }

  function showShareStatus(text: string): void {
    const btn = q('[data-role="share"]');
    const plate = q('[data-role="plate"]');
    if (!btn || !plate) return;
    q('[data-role="share-status"]')?.remove();
    btn.hidden = true;
    const status = document.createElement("span");
    status.className = "share-status";
    status.dataset["role"] = "share-status";
    status.textContent = text;
    plate.appendChild(status);
    if (shareStatusTimer !== null) clearTimeout(shareStatusTimer);
    shareStatusTimer = setTimeout(() => {
      shareStatusTimer = null;
      status.remove();
      btn.hidden = false;
    }, SHARE_STATUS_MS);
  }

  async function runShare(kind: "copy" | "save", layout: ShareLayout): Promise<void> {
    const slab = q(".slab");
    const data = currentData;
    const card = openCard;
    if (!slab || !data || !card) return;
    const asOf = shareAsOf(data, renderedAt);
    const clone = prepareShareClone(slab, data, layout, shareStripText(data.perMode, asOf));
    const blob = share.render(clone);
    let text: string;
    if (kind === "copy") {
      try { await share.copy(blob); text = "Copied"; } catch { text = "Copy failed, try Save"; }
    } else {
      try { share.save(await blob, shareFilename(data.name, asOf, layout)); text = "Saved"; } catch { text = "Save failed"; }
    }
    if (openCard === card) showShareStatus(text);
  }

  function onShadowClick(e: Event): void {
    const t = e.target as Element | null;
    if (t?.closest('[data-role="share-menu"], [data-role="share"]')) return;
    closeShareMenu();
  }

  function anchorFromEvent(e: Event): HTMLAnchorElement | null {
    const t = e.target as Element | null;
    const a = t?.closest<HTMLAnchorElement>("a[data-ys-playerid]") ?? null;
    if (!a) return null;
    // Yahoo renders two anchors per player sharing data-ys-playerid: the name
    // link (/nba/players/<id>) and the note/news icon (/nba/players/<id>/news).
    // Only the name link should trigger the spider; the note icon opens Yahoo's
    // own latest-news popup.
    if (/\/news(?:[/?#]|$)/.test(a.getAttribute("href") ?? "")) return null;
    return a;
  }

  function q<T extends Element = HTMLElement>(sel: string): T | null {
    return openCard?.host.shadowRoot?.querySelector<T>(sel) ?? null;
  }

  /** Mounts the portrait hover preview; `pin` upgrades it straight away. */
  function mount(anchor: HTMLAnchorElement, pin: boolean): void {
    dismiss();
    ensureRadarFonts();
    const host = document.createElement("div");
    host.classList.add(HOST_CLASS);
    const r = anchor.getBoundingClientRect();
    host.style.left = `${window.scrollX + r.left}px`;
    host.style.top  = `${window.scrollY + r.bottom + 6}px`;
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>${RADAR_STYLES}</style>
      <div class="slab">
        <div class="plate" data-role="plate">
          <div class="sub" data-role="sub"></div>
          <div class="name" data-role="name"></div>
        </div>
        <div class="card">
          <div class="verdict" data-role="verdict"><span class="small" data-role="loading">Loading...</span></div>
          <div class="window" data-role="window">
            <div class="body" data-role="body"></div>
            <div class="legend">
              <span data-window="season"><i class="s"></i>Season</span>
              <span data-window="L10"><i class="t"></i>L10</span>
              <span data-window="L5"><i class="g"></i>L5</span>
            </div>
            <div class="hint" data-role="hint">${HINT_TEXT}</div>
          </div>
        </div>
      </div>
    `;
    (root.querySelector('[data-role="name"]') as HTMLElement).textContent = anchor.textContent?.trim() ?? "";
    document.body.appendChild(host);

    const body = root.querySelector('[data-role="body"]') as HTMLElement;
    body.appendChild(renderSpiderChart(null));
    body.addEventListener("click", onAxisClick);
    root.addEventListener("click", onShadowClick);

    openCard = { host, yahooId: anchor.getAttribute("data-ys-playerid")!, pinned: false, portraitLeft: window.scrollX + r.left, position: yahooPosition(anchor.closest("tr") ?? anchor) };
    if (pin) applyPinned();
    void fetchAndRender();
  }

  /** Turns the open preview into the pinned card: close button, table, footnote and strip, placement. */
  function applyPinned(): void {
    if (!openCard || openCard.pinned) return;
    openCard.pinned = true;
    const root = openCard.host.shadowRoot!;
    const slab = root.querySelector(".slab") as HTMLElement;
    root.querySelector('[data-role="hint"]')?.remove();

    const close = document.createElement("button");
    close.className = "close";
    close.dataset["role"] = "close";
    close.setAttribute("aria-label", "Close");
    close.textContent = "×";
    close.addEventListener("click", dismiss);
    root.querySelector('[data-role="plate"]')!.appendChild(close);

    const card = root.querySelector(".card") as HTMLElement;
    const tableWrap = document.createElement("div");
    tableWrap.className = "table";
    tableWrap.dataset["role"] = "table";
    const foot = document.createElement("div");
    foot.className = "foot";
    foot.dataset["role"] = "foot";
    const note = document.createElement("div");
    note.className = "footnote";
    note.textContent = FOOTNOTE_TEXT;
    const strip = document.createElement("div");
    strip.className = "strip empty";
    strip.dataset["role"] = "strip";
    strip.textContent = STRIP_EMPTY_TEXT;
    foot.append(note, strip);
    card.append(tableWrap, foot);

    const placement = pinnedPlacement(openCard.portraitLeft - window.scrollX, window.innerWidth);
    slab.classList.add("pinned", placement.layout);
    openCard.host.style.left = `${window.scrollX + placement.left}px`;
    if (currentData) renderTable();
    addShareIcon();
  }

  async function fetchAndRender(): Promise<void> {
    if (!openCard) return;
    const yahooId = openCard.yahooId;
    let resp: GetSpiderDataResponse;
    try {
      resp = await deps.send({
        type: "getSpiderData",
        yahooId,
        perMode: deps.getPerMode(),
      });
    } catch {
      renderMessage("Stats unavailable. Retry from filter bar.");
      return;
    }
    if (!openCard || openCard.yahooId !== yahooId) return;
    if (resp.ok) renderReady(resp.data);
    else if (resp.reason === "no-mapping") renderMessage("No NBA mapping for this player yet.");
    else renderMessage("Stats unavailable. Retry from filter bar.");
  }

  function renderReady(data: SpiderData): void {
    if (!openCard) return;
    currentData = data;
    const root = openCard.host.shadowRoot!;
    const sub  = root.querySelector('[data-role="sub"]')  as HTMLElement;
    const name = root.querySelector('[data-role="name"]') as HTMLElement;
    name.textContent = data.name;
    const position = openCard.position ?? data.position;
    sub.textContent  = [data.team, position, perModeLabel(data.perMode)].filter(Boolean).join(" · ");
    root.querySelector('[data-role="last-played"]')?.remove();
    if (data.lastPlayed?.old) {
      const line = document.createElement("div");
      line.className = "last-played";
      line.dataset["role"] = "last-played";
      line.textContent = lastPlayedText(data.lastPlayed);
      name.after(line);
    }
    root.querySelector('[data-role="stale"]')?.remove();
    if (data.staleSince !== undefined) {
      const line = document.createElement("div");
      line.className = "last-played";
      line.dataset["role"] = "stale";
      line.textContent = updatedText({ staleSince: data.staleSince }, new Date());
      sub.parentElement?.append(line);
    }
    renderVerdict(data);
    const body = root.querySelector('[data-role="body"]') as HTMLElement;
    body.replaceChildren(renderSpiderChart(data, activeAxisKey));
    for (const slot of ["season", "L10", "L5"] as const) {
      const el = root.querySelector(`.legend [data-window="${slot}"]`) as HTMLElement | null;
      if (el) el.dataset["dim"] = data.windows[slot] ? "0" : "1";
    }
    renderTable();
    renderStrip();
    renderedAt = Date.now();
    addShareIcon();
    if (openCard.pinned) dropInRows(root, 0);
  }

  function renderVerdict(data: SpiderData): void {
    const el = q('[data-role="verdict"]');
    if (!el) return;
    const v = computeVerdict(data);
    el.hidden = false;
    el.dataset["kind"] = v.kind;
    el.replaceChildren();
    if (v.grade) {
      const grade = document.createElement("div");
      grade.className = "grade";
      const a = document.createElement("span");
      a.className = "a";
      a.textContent = v.grade;
      const b = document.createElement("span");
      b.className = "b";
      b.textContent = "L5";
      grade.append(a, b);
      el.appendChild(grade);
    }
    const text = document.createElement("div");
    const big = document.createElement("div");
    big.className = "big";
    big.textContent = v.headline;
    text.appendChild(big);
    if (v.sub) {
      const small = document.createElement("div");
      small.className = "small";
      small.textContent = v.sub;
      text.appendChild(small);
    }
    el.appendChild(text);
  }

  function renderTable(): void {
    const wrap = q('[data-role="table"]');
    if (!wrap || !currentData) return;
    const t = renderMovesTable(currentData);
    wrap.replaceChildren(...(t ? [t] : []));
    const foot = q('[data-role="foot"]');
    if (foot) foot.hidden = false;
    if (!t) fallBackToPortrait();
  }

  /** Nothing to compare: the pinned card stays portrait (spec). */
  function fallBackToPortrait(): void {
    const slab = q(".slab");
    if (openCard && slab?.classList.contains("landscape")) {
      slab.classList.replace("landscape", "portrait");
      openCard.host.style.left = `${openCard.portraitLeft}px`;
    }
  }

  function renderMessage(text: string): void {
    if (!openCard) return;
    const root = openCard.host.shadowRoot!;
    const body = root.querySelector('[data-role="body"]') as HTMLElement;
    const msg = document.createElement("div");
    msg.className = "msg";
    msg.textContent = text;
    body.replaceChildren(msg);
    const verdict = root.querySelector('[data-role="verdict"]') as HTMLElement | null;
    if (verdict) verdict.hidden = true;
    // No stats: no pin hint, no table or footnote, no share, and a pinned card stays portrait.
    currentData = null;
    removeShare();
    root.querySelector('[data-role="hint"]')?.remove();
    root.querySelector('[data-role="table"]')?.replaceChildren();
    const foot = root.querySelector('[data-role="foot"]') as HTMLElement | null;
    if (foot) foot.hidden = true;
    fallBackToPortrait();
  }

  function perModeLabel(p: PerModeKey): string {
    return p === "PerGame" ? "Per Game" : "Per 36";
  }

  function windowSlot(w: WindowKey): keyof SpiderData["windows"] {
    return w === "Season" ? "season" : w === "Last10" ? "L10" : "L5";
  }
  function windowLabel(w: WindowKey): string {
    return w === "Season" ? "Season" : w === "Last10" ? "L10" : "L5";
  }
  function ordinal(n: number): string {
    const s = ["th", "st", "nd", "rd"];
    const v = n % 100;
    return n + (s[(v - 20) % 10] ?? s[v] ?? s[0]!);
  }
  function axisLabel(key: SpiderStatKey): string {
    return SPIDER_AXES.find((a) => a.key === key)?.label ?? key;
  }

  function renderStrip(): void {
    if (!openCard?.pinned) return;
    const strip = q('[data-role="strip"]');
    const foot = q('[data-role="foot"]');
    if (!strip || !foot) return;
    foot.classList.toggle("axis", activeAxisKey !== null);
    if (!activeAxisKey) {
      strip.className = "strip empty";
      strip.textContent = STRIP_EMPTY_TEXT;
      return;
    }
    const key = activeAxisKey;
    const w = deps.getWindow();
    const slice = currentData?.windows[windowSlot(w)] ?? null;
    const label = axisLabel(key);
    const ctx = `${windowLabel(w)} · ${perModeLabel(deps.getPerMode())}`;
    const rank = slice?.ranks[key];
    const nVal = slice?.n[key];
    const val = slice?.values[key];
    const avg = slice?.leagueAvg[key];
    const pct = slice?.percentiles[key];

    if (slice === null || rank === undefined || val === undefined) {
      strip.className = "strip";
      strip.textContent = `${label} - no ${windowLabel(w)} data`;
      return;
    }

    strip.className = "strip";
    strip.innerHTML = `
      <div class="stat">${label} <span class="ctx">· ${ctx}</span></div>
      <div class="grid">
        <div><div class="lbl">Rank</div><div class="val">${ordinal(rank)} of ${nVal ?? "?"}</div></div>
        <div><div class="lbl">League avg</div><div class="val">${avg !== undefined ? formatAxisValue(key, avg) : "-"}</div></div>
        <div><div class="lbl">Player</div><div class="val you">${formatAxisValue(key, val)}</div></div>
        <div><div class="lbl">Percentile</div><div class="val">${pct !== undefined ? ordinal(Math.round(pct)) : "-"}</div></div>
      </div>`;
  }

  function redrawChart(): void {
    const body = q('[data-role="body"]');
    if (!body) return;
    body.replaceChildren(renderSpiderChart(currentData, activeAxisKey));
  }

  function onAxisClick(e: Event): void {
    if (!openCard?.pinned) return;
    const t = e.target as Element | null;
    const hit = t?.closest<SVGCircleElement>("circle[data-role='axis-hit']");
    if (!hit) return;
    const key = hit.getAttribute("data-axis-key") as SpiderStatKey | null;
    if (!key) return;
    activeAxisKey = activeAxisKey === key ? null : key;
    redrawChart();
    renderStrip();
  }

  function onMouseOver(e: Event): void {
    const a = anchorFromEvent(e);
    if (!a) return;
    if (openCard?.pinned) return;
    hoveredAnchor = a;
    if (hoverTimer !== null) clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => mount(a, false), HOVER_DELAY_MS);
  }
  function onMouseOut(e: Event): void {
    const a = anchorFromEvent(e);
    if (!a) return;
    if (a !== hoveredAnchor) return;
    if (openCard?.pinned) return;
    if (hoverTimer !== null) { clearTimeout(hoverTimer); hoverTimer = null; }
    if (openCard && !openCard.pinned) dismiss();
  }
  function onClick(e: Event): void {
    const a = anchorFromEvent(e);
    if (!a) return;
    e.preventDefault();
    e.stopPropagation();
    if (hoverTimer !== null) { clearTimeout(hoverTimer); hoverTimer = null; }
    if (openCard && !openCard.pinned && openCard.yahooId === a.getAttribute("data-ys-playerid")) {
      void glideToPinned(openCard.host.shadowRoot!, applyPinned);
      return;
    }
    mount(a, true);
  }
  function onKeyDown(e: KeyboardEvent): void {
    if (e.key === "Escape" && closeShareMenu()) return;
    if (e.key === "Escape" && openCard?.pinned) dismiss();
  }
  function onDocClick(e: Event): void {
    if (!openCard?.pinned) return;
    const t = e.target as Node;
    if (openCard.host.contains(t)) return;
    if (t instanceof Element && t.closest("a[data-ys-playerid]")) return;
    if (deps.safeAreas) {
      for (const el of deps.safeAreas) {
        if (el.contains(t)) return;
      }
    }
    dismiss();
  }

  table.addEventListener("mouseover", onMouseOver);
  table.addEventListener("mouseout", onMouseOut);
  table.addEventListener("click", onClick, true);
  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("click", onDocClick);

  return {
    teardown: () => {
      dismiss();
      if (hoverTimer !== null) clearTimeout(hoverTimer);
      table.removeEventListener("mouseover", onMouseOver);
      table.removeEventListener("mouseout", onMouseOut);
      table.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("click", onDocClick);
    },
    onPerModeChange: () => {
      if (openCard) void fetchAndRender();
    },
    onWindowChange: () => {
      if (openCard) renderStrip();
    },
  };
}
