import { afterEach, describe, expect, it, vi } from "vitest";
import { ensureRadarFonts } from "../../src/ui/radar-fonts.js";

describe("ensureRadarFonts", () => {
  afterEach(() => { document.head.innerHTML = ""; vi.unstubAllGlobals(); });

  it("adds six font faces once, with extension URLs", () => {
    vi.stubGlobal("chrome", { runtime: { getURL: (p: string) => `chrome-extension://x/${p}` } });
    ensureRadarFonts(); ensureRadarFonts();
    const styles = document.head.querySelectorAll("style#hoopradar-fonts");
    expect(styles.length).toBe(1);
    const css = styles[0]!.textContent!;
    expect(css.match(/@font-face/g)!.length).toBe(6);
    expect(css).toContain("chrome-extension://x/public/fonts/barlow-condensed-latin-800-normal.woff2");
    expect(css).toContain("'HoopRadar Barlow Condensed'");
  });

  it("does nothing without chrome.runtime", () => {
    vi.stubGlobal("chrome", {});
    ensureRadarFonts();
    expect(document.head.querySelector("#hoopradar-fonts")).toBeNull();
  });
});
