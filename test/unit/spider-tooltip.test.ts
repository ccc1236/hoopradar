import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSpiderTooltipController } from "../../src/ui/spider-tooltip.js";
import type { GetSpiderDataRequest, GetSpiderDataResponse, SpiderData } from "../../src/shared/spider.js";

function makeRow(yahooId: string): { table: HTMLTableElement; anchor: HTMLAnchorElement } {
  const table = document.createElement("table");
  const tbody = document.createElement("tbody");
  const tr = document.createElement("tr");
  const td = document.createElement("td");
  const a = document.createElement("a");
  a.setAttribute("data-ys-playerid", yahooId);
  a.setAttribute("href", `/nba/players/${yahooId}/`);
  a.textContent = "Player Name";
  td.appendChild(a);
  tr.appendChild(td);
  tbody.appendChild(tr);
  table.appendChild(tbody);
  return { table, anchor: a };
}

const fullData: SpiderData = {
  name: "P", team: "PHX", position: "SG", perMode: "PerGame",
  windows: {
    season: { values: { PTS: 20, REB: 8 }, percentiles: { PTS: 65, REB: 70 }, ranks: { PTS: 80, REB: 60 }, n: { PTS: 240, REB: 240 }, leagueAvg: { PTS: 14, REB: 5 } },
    L10:    { values: { PTS: 24, REB: 9 }, percentiles: { PTS: 78, REB: 75 }, ranks: { PTS: 52, REB: 48 }, n: { PTS: 238, REB: 238 }, leagueAvg: { PTS: 14, REB: 5 } },
    L5:     { values: { PTS: 28, REB: 10 }, percentiles: { PTS: 85, REB: 82 }, ranks: { PTS: 35, REB: 30 }, n: { PTS: 236, REB: 236 }, leagueAvg: { PTS: 13.9, REB: 5 } },
  },
};

// All nine axes, trending up (L5 beats Season on 6 of 9, down on 3).
const AXIS_KEYS = ["FG3M", "PTS", "REB", "AST", "STL", "BLK", "TOV", "TS_PCT", "USG_PCT"] as const;
function fullSlice(pcts: number[]): NonNullable<SpiderData["windows"]["season"]> {
  const s: NonNullable<SpiderData["windows"]["season"]> = { values: {}, percentiles: {}, ranks: {}, n: {}, leagueAvg: {} };
  AXIS_KEYS.forEach((k, i) => { s.percentiles[k] = pcts[i]!; s.values[k] = pcts[i]! / 10; s.ranks[k] = 101 - pcts[i]!; s.n[k] = 240; s.leagueAvg[k] = 5; });
  return s;
}
const trendingUpData: SpiderData = {
  name: "Jalen Johnson", team: "ATL", position: "F", perMode: "PerGame",
  windows: {
    season: fullSlice([55, 80, 88, 78, 75, 60, 30, 62, 79]),
    L10:    fullSlice([62, 77, 91, 82, 70, 64, 36, 68, 76]),
    L5:     fullSlice([74, 72, 94, 88, 58, 68, 52, 76, 72]),
  },
};

describe("spider tooltip controller", () => {
  let send: ReturnType<typeof vi.fn<[GetSpiderDataRequest], Promise<GetSpiderDataResponse>>>;
  let controller: ReturnType<typeof createSpiderTooltipController>;
  let row: ReturnType<typeof makeRow>;

  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = "";
    row = makeRow("5583");
    document.body.appendChild(row.table);
    send = vi.fn().mockResolvedValue({
      type: "getSpiderDataResponse",
      ok: true,
      data: fullData,
    } satisfies GetSpiderDataResponse);
    controller = createSpiderTooltipController({
      table: row.table,
      send,
      getPerMode: () => "PerGame",
      getWindow: () => "Last5",
    });
  });
  afterEach(() => {
    Object.defineProperty(window, "innerWidth", { value: 1024, configurable: true });
    controller.teardown();
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  function mouseover(): void {
    row.anchor.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
  }
  function mouseout(): void {
    row.anchor.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }));
  }
  function click(target: HTMLElement = row.anchor): void {
    target.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  }

  async function openWith(data: SpiderData): Promise<ShadowRoot> {
    send.mockResolvedValue({ type: "getSpiderDataResponse", ok: true, data });
    mouseover();
    await vi.advanceTimersByTimeAsync(300);
    return document.querySelector(".hoopradar-spider-host")!.shadowRoot!;
  }

  it("shows the last played line when his last game is old", async () => {
    const root = await openWith({ ...fullData, lastPlayed: { date: "2026-10-12T00:00:00", daysAgo: 21, teamGamesSince: 9, old: true } });
    expect(root.querySelector('[data-role="last-played"]')!.textContent).toBe("Last played Oct 12 (3 weeks ago)");
  });

  it("shows no last played line for a recent game, or without the data", async () => {
    const recent = await openWith({ ...fullData, lastPlayed: { date: "2026-11-05T00:00:00", daysAgo: 2, teamGamesSince: 1, old: false } });
    expect(recent.querySelector('[data-role="last-played"]')).toBeNull();
    controller.onPerModeChange();
    const absent = await openWith(fullData);
    expect(absent.querySelector('[data-role="last-played"]')).toBeNull();
  });

  it("says when the card shows saved data after a failed refresh", async () => {
    const root = await openWith({ ...fullData, staleSince: new Date(2026, 10, 3).getTime() });
    expect(root.querySelector('[data-role="stale"]')!.textContent).toBe("Couldn't update. Showing data from Nov 3");
    controller.onPerModeChange();
    const fresh = await openWith(fullData);
    expect(fresh.querySelector('[data-role="stale"]')).toBeNull();
  });

  it("shows Yahoo's position for the player, since nba.com sends none", async () => {
    const span = document.createElement("span");
    span.textContent = "PHX - SG,SF";
    document.querySelector('a[data-ys-playerid]')!.after(span);
    const root = await openWith({ ...fullData, position: "" });
    expect(root.querySelector('[data-role="sub"]')!.textContent).toBe("PHX · SG,SF · Per Game");
  });

  it("leaves out the position when Yahoo has none", async () => {
    const root = await openWith({ ...fullData, position: "" });
    expect(root.querySelector('[data-role="sub"]')!.textContent).toBe("PHX · Per Game");
  });

  it("left-aligns the card even when Yahoo centres its page text", async () => {
    const root = await openWith(fullData);
    expect(root.querySelector("style")!.textContent).toMatch(/:host \{[^}]*text-align: left/);
  });

  it("does not mount a card on bare mouseover before 300ms", () => {
    mouseover();
    vi.advanceTimersByTime(200);
    expect(document.querySelector(".hoopradar-spider-host")).toBeNull();
  });

  it("mounts the card after 300ms and dispatches a fetch", async () => {
    mouseover();
    vi.advanceTimersByTime(300);
    await Promise.resolve();
    expect(send).toHaveBeenCalledWith({
      type: "getSpiderData",
      yahooId: "5583",
      perMode: "PerGame",
    });
    expect(document.querySelector(".hoopradar-spider-host")).not.toBeNull();
  });

  it("cancels the mount when mouseout happens before 300ms", () => {
    mouseover();
    vi.advanceTimersByTime(100);
    mouseout();
    vi.advanceTimersByTime(300);
    expect(document.querySelector(".hoopradar-spider-host")).toBeNull();
  });

  it("pinning prevents default navigation on the anchor click", () => {
    const ev = new MouseEvent("click", { bubbles: true, cancelable: true });
    row.anchor.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
  });

  it("renders 3 data polygons after a successful fetch", async () => {
    click();
    await vi.waitFor(() => {
      const host = document.querySelector(".hoopradar-spider-host");
      expect(host?.shadowRoot?.querySelectorAll("polygon[data-role='window']").length).toBe(3);
    });
  });

  it("ESC dismisses a pinned card", async () => {
    click();
    await vi.waitFor(() => {
      expect(document.querySelector(".hoopradar-spider-host")).not.toBeNull();
    });
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(document.querySelector(".hoopradar-spider-host")).toBeNull();
  });

  it("opening a second pin dismisses the first", async () => {
    const row2 = makeRow("9999");
    row.table.querySelector("tbody")!.appendChild(row2.anchor.closest("tr")!);
    click();
    await vi.waitFor(() => expect(document.querySelectorAll(".hoopradar-spider-host").length).toBe(1));
    click(row2.anchor);
    await vi.waitFor(() => expect(document.querySelectorAll(".hoopradar-spider-host").length).toBe(1));
  });

  it("shows a 'no mapping' message when the SW responds with reason=no-mapping", async () => {
    send.mockResolvedValueOnce({
      type: "getSpiderDataResponse",
      ok: false,
      reason: "no-mapping",
    } satisfies GetSpiderDataResponse);
    click();
    await vi.waitFor(() => {
      const host = document.querySelector(".hoopradar-spider-host");
      expect(host?.shadowRoot?.textContent ?? "").toContain("No NBA mapping");
    });
  });

  it("ignores the note-icon anchor (same data-ys-playerid, /news href)", () => {
    const note = document.createElement("a");
    note.setAttribute("data-ys-playerid", "5583");
    note.setAttribute("href", "https://sports.yahoo.com/nba/players/5583/news");
    note.textContent = "note";
    row.anchor.closest("td")!.appendChild(note);

    note.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    vi.advanceTimersByTime(300);
    expect(document.querySelector(".hoopradar-spider-host")).toBeNull();

    const ev = new MouseEvent("click", { bubbles: true, cancelable: true });
    note.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
  });

  it("does not dismiss a pinned card when clicking inside a safeArea element", async () => {
    controller.teardown();
    const safe = document.createElement("div");
    safe.id = "safe";
    const inner = document.createElement("select");
    safe.appendChild(inner);
    document.body.appendChild(safe);

    controller = createSpiderTooltipController({
      table: row.table,
      send,
      getPerMode: () => "PerGame",
      getWindow: () => "Last5",
      safeAreas: [safe],
    });

    click();
    await vi.waitFor(() => expect(document.querySelector(".hoopradar-spider-host")).not.toBeNull());

    inner.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(document.querySelector(".hoopradar-spider-host")).not.toBeNull();
  });

  it("shows an empty detail strip on a pinned card", async () => {
    click();
    await vi.waitFor(() => {
      const host = document.querySelector(".hoopradar-spider-host");
      expect(host?.shadowRoot?.querySelector('[data-role="strip"]')).not.toBeNull();
    });
  });

  it("does not render a detail strip on a hover-preview card", () => {
    mouseover();
    vi.advanceTimersByTime(300);
    const host = document.querySelector(".hoopradar-spider-host");
    expect(host?.shadowRoot?.querySelector('[data-role="strip"]')).toBeNull();
  });

  function clickAxis(key: string): void {
    const host = document.querySelector(".hoopradar-spider-host")!;
    const hit = host.shadowRoot!.querySelector<SVGCircleElement>(`circle[data-axis-key="${key}"]`)!;
    hit.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  }
  function stripText(): string {
    const host = document.querySelector(".hoopradar-spider-host")!;
    return host.shadowRoot!.querySelector('[data-role="strip"]')!.textContent ?? "";
  }

  it("populates the strip with rank, league avg, player value and percentile on axis click", async () => {
    click();
    await vi.waitFor(() => {
      const host = document.querySelector(".hoopradar-spider-host");
      expect(host).not.toBeNull();
      // wait until data polygons are rendered (renderReady has fired)
      expect(host!.shadowRoot!.querySelectorAll("polygon[data-role='window']").length).toBeGreaterThan(0);
    });
    clickAxis("PTS");
    const txt = stripText();
    expect(txt).toContain("PTS");
    expect(txt).toContain("L5");          // active window label (getWindow returns Last5)
    expect(txt).toContain("35th of 236"); // rank/n from the L5 fixture slice
    expect(txt).toContain("28");          // player value
    expect(txt).toContain("13.9");        // league avg
    expect(txt).toContain("85th");        // percentile
  });

  it("toggles the strip off when the active axis is clicked again", async () => {
    click();
    await vi.waitFor(() => {
      const host = document.querySelector(".hoopradar-spider-host");
      expect(host).not.toBeNull();
      // wait until data polygons are rendered (renderReady has fired)
      expect(host!.shadowRoot!.querySelectorAll("polygon[data-role='window']").length).toBeGreaterThan(0);
    });
    clickAxis("PTS");
    expect(stripText()).toContain("PTS");
    clickAxis("PTS");
    expect(stripText()).toContain("Click an axis");
  });

  it("re-renders the strip on window change without a new fetch", async () => {
    controller.teardown();
    let win: import("../../src/shared/types.js").WindowKey = "Last5";
    controller = createSpiderTooltipController({
      table: row.table,
      send,
      getPerMode: () => "PerGame",
      getWindow: () => win,
    });
    click();
    await vi.waitFor(() => {
      const host = document.querySelector(".hoopradar-spider-host");
      expect(host).not.toBeNull();
      expect(host!.shadowRoot!.querySelectorAll("polygon[data-role='window']").length).toBeGreaterThan(0);
    });
    const callsAfterFetch = send.mock.calls.length;
    const host = document.querySelector(".hoopradar-spider-host")!;
    const hit = host.shadowRoot!.querySelector<SVGCircleElement>(`circle[data-axis-key="PTS"]`)!;
    hit.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(host.shadowRoot!.querySelector('[data-role="strip"]')!.textContent).toContain("35th of 236"); // L5

    win = "Season";
    controller.onWindowChange();
    const txt = host.shadowRoot!.querySelector('[data-role="strip"]')!.textContent ?? "";
    expect(txt).toContain("Season");
    expect(txt).toContain("80th of 240"); // season rank/n
    expect(send.mock.calls.length).toBe(callsAfterFetch); // no extra fetch
  });

  it("shows a no-data note when the active window slice is null", async () => {
    controller.teardown();
    let win: import("../../src/shared/types.js").WindowKey = "Last5";
    send = vi.fn().mockResolvedValue({
      type: "getSpiderDataResponse",
      ok: true,
      data: {
        ...fullData,
        windows: { ...fullData.windows, L5: null },
      },
    } satisfies GetSpiderDataResponse);
    controller = createSpiderTooltipController({
      table: row.table,
      send,
      getPerMode: () => "PerGame",
      getWindow: () => win,
    });
    click();
    await vi.waitFor(() => {
      const host = document.querySelector(".hoopradar-spider-host");
      expect(host).not.toBeNull();
      // wait until renderReady fires (axis-hit circles require non-null data)
      expect(host!.shadowRoot!.querySelector(`circle[data-axis-key="PTS"]`)).not.toBeNull();
    });
    const host = document.querySelector(".hoopradar-spider-host")!;
    host.shadowRoot!.querySelector<SVGCircleElement>(`circle[data-axis-key="PTS"]`)!
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(host.shadowRoot!.querySelector('[data-role="strip"]')!.textContent).toContain("no L5 data");
  });

  it("switches the strip content when a different axis is clicked", async () => {
    click();
    await vi.waitFor(() => {
      const host = document.querySelector(".hoopradar-spider-host");
      expect(host).not.toBeNull();
      expect(host!.shadowRoot!.querySelectorAll("polygon[data-role='window']").length).toBeGreaterThan(0);
    });
    clickAxis("PTS");
    expect(stripText()).toContain("35th of 236"); // PTS L5 rank/n
    clickAxis("REB");
    const txt = stripText();
    expect(txt).toContain("REB");
    expect(txt).toContain("30th of 236"); // REB L5 rank/n
    expect(txt).not.toContain("35th of 236"); // PTS row replaced
  });

  it("keeps the strip populated after a per-mode change (refetch)", async () => {
    click();
    await vi.waitFor(() => {
      const host = document.querySelector(".hoopradar-spider-host");
      expect(host).not.toBeNull();
      expect(host!.shadowRoot!.querySelectorAll("polygon[data-role='window']").length).toBeGreaterThan(0);
    });
    clickAxis("PTS");
    expect(stripText()).toContain("35th of 236");
    const callsBefore = send.mock.calls.length;
    controller.onPerModeChange();
    await vi.waitFor(() => expect(send.mock.calls.length).toBe(callsBefore + 1));
    await vi.waitFor(() => expect(stripText()).toContain("35th of 236"));
    expect(stripText()).not.toContain("Click an axis");
  });

  function shadow(): ShadowRoot {
    return document.querySelector(".hoopradar-spider-host")!.shadowRoot!;
  }

  it("shows the verdict banner after data arrives", async () => {
    const root = await openWith(trendingUpData);
    await vi.waitFor(() => expect(root.querySelector('[data-role="verdict"]')!.getAttribute("data-kind")).toBe("up"));
    const v = root.querySelector('[data-role="verdict"]')!;
    expect(v.textContent).toContain("Trending up");
    expect(v.textContent).toContain("▲ 6/9");
  });

  it("the hover preview has no table, no close button, and shows the hint", async () => {
    const root = await openWith(trendingUpData);
    expect(root.querySelector('[data-role="table"] table')).toBeNull();
    expect(root.querySelector('[data-role="close"]')).toBeNull();
    expect(root.querySelector('[data-role="hint"]')).not.toBeNull();
  });

  it("pinning an open preview upgrades the same card to landscape with the moves table", async () => {
    Object.defineProperty(window, "innerWidth", { value: 1400, configurable: true });
    const root = await openWith(trendingUpData);
    click();
    await vi.waitFor(() => expect(root.querySelector(".slab")!.classList.contains("pinned")).toBe(true));
    expect(document.querySelectorAll(".hoopradar-spider-host").length).toBe(1);
    expect(shadow()).toBe(root);
    expect(root.querySelector(".slab")!.classList.contains("landscape")).toBe(true);
    expect(root.querySelectorAll('tr[data-role="move"]').length).toBe(6);
    expect(root.querySelector('[data-role="hint"]')).toBeNull();
  });

  it("stays portrait with the table when the window is too narrow", async () => {
    Object.defineProperty(window, "innerWidth", { value: 600, configurable: true });
    send.mockResolvedValue({ type: "getSpiderDataResponse", ok: true, data: trendingUpData });
    click();
    await vi.waitFor(() => {
      const slab = shadow().querySelector(".slab")!;
      expect(slab.classList.contains("portrait")).toBe(true);
      expect(slab.querySelectorAll('tr[data-role="move"]').length).toBeGreaterThan(0);
    });
  });

  it("shows out since instead of a verdict for a player who is still out", async () => {
    const root = await openWith({ ...trendingUpData, lastPlayed: { date: "2026-10-12T00:00:00", daysAgo: 21, teamGamesSince: 9, old: true } });
    await vi.waitFor(() => expect(root.querySelector('[data-role="verdict"]')!.getAttribute("data-kind")).toBe("absent"));
    expect(root.querySelector('[data-role="verdict"]')!.textContent).toContain("Out since Oct 12");
  });

  it("keeps the card pinned with the table and open strip after a per-mode change", async () => {
    send.mockResolvedValue({ type: "getSpiderDataResponse", ok: true, data: trendingUpData });
    click();
    await vi.waitFor(() => expect(shadow().querySelectorAll('tr[data-role="move"]').length).toBe(6));
    const root = shadow();
    clickAxis("PTS");
    controller.onPerModeChange();
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(root.querySelectorAll('tr[data-role="move"]').length).toBe(6));
    expect(root.querySelector(".slab")!.classList.contains("pinned")).toBe(true);
    expect(root.querySelector('[data-role="strip"]')!.textContent).toContain("Rank");
  });

  it("stays portrait when there is nothing to compare", async () => {
    Object.defineProperty(window, "innerWidth", { value: 1400, configurable: true });
    send.mockResolvedValue({ type: "getSpiderDataResponse", ok: true, data: { ...trendingUpData, windows: { ...trendingUpData.windows, season: null } } });
    click();
    await vi.waitFor(() => expect(shadow().querySelector('[data-role="verdict"]')!.getAttribute("data-kind")).toBe("none"));
    const slab = shadow().querySelector(".slab")!;
    expect(slab.classList.contains("portrait")).toBe(true);
    expect(slab.classList.contains("landscape")).toBe(false);
  });

  it("pinning a second player mid-glide leaves exactly one card", async () => {
    const second = makeRow("7777");
    row.table.querySelector("td")!.appendChild(second.anchor);
    await openWith(trendingUpData);
    click();
    second.anchor.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(document.querySelectorAll(".hoopradar-spider-host").length).toBe(1));
    expect(send).toHaveBeenLastCalledWith(expect.objectContaining({ yahooId: "7777" }));
  });
  it("keeps a pinned unmapped player portrait, without the table or footnote", async () => {
    Object.defineProperty(window, "innerWidth", { value: 1400, configurable: true });
    send.mockResolvedValue({ type: "getSpiderDataResponse", ok: false, reason: "no-mapping" });
    click();
    await vi.waitFor(() => expect(shadow().textContent).toContain("No NBA mapping"));
    const slab = shadow().querySelector(".slab")!;
    expect(slab.classList.contains("portrait")).toBe(true);
    expect(slab.classList.contains("landscape")).toBe(false);
    expect((shadow().querySelector('[data-role="foot"]') as HTMLElement).hidden).toBe(true);
  });

  it("drops the pin hint for a player with no stats", async () => {
    send.mockResolvedValue({ type: "getSpiderDataResponse", ok: false, reason: "no-mapping" });
    mouseover();
    await vi.advanceTimersByTimeAsync(300);
    await vi.waitFor(() => expect(shadow().textContent).toContain("No NBA mapping"));
    expect(shadow().querySelector('[data-role="hint"]')).toBeNull();
  });

  it("removes a hover preview at once, even with motion on", async () => {
    const orig = Element.prototype.animate;
    Element.prototype.animate = vi.fn(() => ({ finished: new Promise(() => {}), cancel() {}, pause() {} })) as never;
    try {
      await openWith(trendingUpData);
      mouseout();
      expect(document.querySelector(".hoopradar-spider-host")).toBeNull();
    } finally {
      if (orig) Element.prototype.animate = orig; else delete (Element.prototype as { animate?: unknown }).animate;
    }
  });
});

describe("share icon and menu", () => {
  let send: ReturnType<typeof vi.fn<[GetSpiderDataRequest], Promise<GetSpiderDataResponse>>>;
  let share: {
    render: ReturnType<typeof vi.fn<[HTMLElement], Promise<Blob>>>;
    copy: ReturnType<typeof vi.fn<[Promise<Blob>], Promise<void>>>;
    save: ReturnType<typeof vi.fn<[Blob, string], void>>;
  };
  let controller: ReturnType<typeof createSpiderTooltipController>;
  let row: ReturnType<typeof makeRow>;

  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = "";
    Object.defineProperty(window, "innerWidth", { value: 1400, configurable: true });
    row = makeRow("5583");
    document.body.appendChild(row.table);
    send = vi.fn().mockResolvedValue({ type: "getSpiderDataResponse", ok: true, data: trendingUpData });
    share = {
      render: vi.fn(async (_c: HTMLElement) => new Blob(["png"])),
      copy: vi.fn(async (b: Promise<Blob>) => { await b; }),
      save: vi.fn((_b: Blob, _f: string) => {}),
    };
    controller = createSpiderTooltipController({ table: row.table, send, getPerMode: () => "PerGame", getWindow: () => "Last5", share });
  });
  afterEach(() => {
    controller.teardown();
    vi.useRealTimers();
    Object.defineProperty(window, "innerWidth", { value: 1024, configurable: true });
    document.body.innerHTML = "";
  });

  async function openWith(data: SpiderData): Promise<ShadowRoot> {
    send.mockResolvedValue({ type: "getSpiderDataResponse", ok: true, data });
    row.anchor.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    await vi.advanceTimersByTimeAsync(300);
    return document.querySelector(".hoopradar-spider-host")!.shadowRoot!;
  }
  async function pinWith(data: SpiderData): Promise<ShadowRoot> {
    send.mockResolvedValue({ type: "getSpiderDataResponse", ok: true, data });
    row.anchor.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    await vi.advanceTimersByTimeAsync(0);
    return document.querySelector(".hoopradar-spider-host")!.shadowRoot!;
  }
  function menuLabels(root: ShadowRoot): string[] {
    return [...root.querySelectorAll('[data-role="share-menu"] button')].map((b) => b.textContent ?? "");
  }
  async function pick(root: ShadowRoot, action: string): Promise<void> {
    (root.querySelector('[data-role="share"]') as HTMLElement).click();
    (root.querySelector(`[data-action="${action}"]`) as HTMLElement).click();
    await vi.advanceTimersByTimeAsync(0);
  }

  it("no share icon on a hover preview", async () => {
    const root = await openWith(trendingUpData);
    expect(root.querySelector('[data-role="share"]')).toBeNull();
  });

  it("a pinned card with data has a share icon whose menu lists four actions", async () => {
    const root = await pinWith(trendingUpData);
    (root.querySelector('[data-role="share"]') as HTMLElement).click();
    expect(menuLabels(root)).toEqual(["Copy wide", "Copy tall", "Save wide", "Save tall"]);
  });

  it("a card with nothing to compare offers only the tall actions", async () => {
    const root = await pinWith({ ...trendingUpData, windows: { ...trendingUpData.windows, season: null } });
    (root.querySelector('[data-role="share"]') as HTMLElement).click();
    expect(menuLabels(root)).toEqual(["Copy tall", "Save tall"]);
  });

  it("Save tall saves a portrait clone under the right filename and says Saved", async () => {
    const root = await pinWith(trendingUpData);
    await pick(root, "save-tall");
    const clone = share.render.mock.calls[0]![0] as HTMLElement;
    expect(clone.classList.contains("portrait")).toBe(true);
    expect(share.save).toHaveBeenCalledWith(expect.any(Blob), expect.stringMatching(/^hoopradar-jalen-johnson-\d{4}-\d{2}-\d{2}-tall\.png$/));
    expect(root.querySelector('[data-role="share-status"]')!.textContent).toBe("Saved");
    expect(root.querySelector('[data-role="share-menu"]')).toBeNull();
  });

  it("Copy wide copies a landscape clone and says Copied", async () => {
    const root = await pinWith(trendingUpData);
    await pick(root, "copy-wide");
    expect((share.render.mock.calls[0]![0] as HTMLElement).classList.contains("landscape")).toBe(true);
    expect(share.copy).toHaveBeenCalledTimes(1);
    expect(root.querySelector('[data-role="share-status"]')!.textContent).toBe("Copied");
    await vi.advanceTimersByTimeAsync(1800);
    expect(root.querySelector('[data-role="share-status"]')).toBeNull();
    expect(root.querySelector('[data-role="share"]')).not.toBeNull();
  });

  it("a rejected copy says Copy failed, try Save, and Save still works", async () => {
    share.copy.mockRejectedValueOnce(new DOMException("denied", "NotAllowedError"));
    const root = await pinWith(trendingUpData);
    await pick(root, "copy-wide");
    expect(root.querySelector('[data-role="share-status"]')!.textContent).toBe("Copy failed, try Save");
    await vi.advanceTimersByTimeAsync(1800);
    await pick(root, "save-wide");
    expect(share.save).toHaveBeenCalledTimes(1);
  });

  it("Escape closes the menu first and keeps the card pinned", async () => {
    const root = await pinWith(trendingUpData);
    (root.querySelector('[data-role="share"]') as HTMLElement).click();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(root.querySelector('[data-role="share-menu"]')).toBeNull();
    expect(document.querySelector(".hoopradar-spider-host")).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(document.querySelector(".hoopradar-spider-host")).toBeNull();
  });

  it("a click outside the menu but inside the card closes the menu without unpinning", async () => {
    const root = await pinWith(trendingUpData);
    (root.querySelector('[data-role="share"]') as HTMLElement).click();
    (root.querySelector('[data-role="verdict"]') as HTMLElement).click();
    expect(root.querySelector('[data-role="share-menu"]')).toBeNull();
    expect(document.querySelector(".hoopradar-spider-host")).not.toBeNull();
  });

  it("the share icon goes when a refetch fails", async () => {
    const root = await pinWith(trendingUpData);
    expect(root.querySelector('[data-role="share"]')).not.toBeNull();
    send.mockRejectedValueOnce(new Error("offline"));
    controller.onPerModeChange();
    await vi.advanceTimersByTimeAsync(0);
    expect(root.querySelector('[data-role="share"]')).toBeNull();
  });
});
