import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { embeddedFontCss, resetFontCacheForTests } from "../../src/ui/share-render.js";
import { RADAR_FACES } from "../../src/ui/radar-fonts.js";

describe("embeddedFontCss", () => {
  beforeEach(() => {
    resetFontCacheForTests();
    vi.stubGlobal("chrome", { runtime: { getURL: (p: string) => `chrome-extension://x/${p}` } });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("embeds every radar face as a woff2 data URL and fetches each file once", async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer }) as unknown as Response);
    const css = await embeddedFontCss(fetchImpl as unknown as typeof fetch);
    expect(css.match(/@font-face/g)!.length).toBe(RADAR_FACES.length);
    expect(css).toContain("url(data:font/woff2;base64,AQID)");
    expect(css).toContain("font-family: 'HoopRadar Barlow Condensed'");
    expect(fetchImpl).toHaveBeenCalledWith("chrome-extension://x/public/fonts/barlow-latin-400-normal.woff2");
    await embeddedFontCss(fetchImpl as unknown as typeof fetch);
    expect(fetchImpl).toHaveBeenCalledTimes(RADAR_FACES.length);
  });
});
