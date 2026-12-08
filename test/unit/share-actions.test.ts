import { afterEach, describe, expect, it, vi } from "vitest";
import { copyPng } from "../../src/ui/share-actions.js";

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
});
