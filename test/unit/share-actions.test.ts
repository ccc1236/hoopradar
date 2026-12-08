import { afterEach, describe, expect, it, vi } from "vitest";
import { copyPng, savePng } from "../../src/ui/share-actions.js";

describe("share actions", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("copyPng hands the clipboard a promise so the click's activation is kept", async () => {
    const write = vi.fn(async () => {});
    const items: Record<string, unknown>[] = [];
    vi.stubGlobal("ClipboardItem", class { constructor(d: Record<string, unknown>) { items.push(d); } });
    vi.stubGlobal("navigator", { clipboard: { write } });
    const p = Promise.resolve(new Blob());
    await copyPng(p);
    expect(items[0]!["image/png"]).toBe(p);
    expect(write).toHaveBeenCalledTimes(1);
  });

  it("savePng clicks a download link with the filename", () => {
    const clicked: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { clicked.push(this); });
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
    savePng(new Blob(), "hoopradar-a-2026-12-08-wide.png");
    const a = clicked[0]!;
    expect(a.download).toBe("hoopradar-a-2026-12-08-wide.png");
    expect(a.href).toBe("blob:x");
  });
});
