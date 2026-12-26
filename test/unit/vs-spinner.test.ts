import { afterEach, describe, expect, it } from "vitest";
import { showVsSpinner } from "../../src/ui/vs-spinner.js";

const ring = () => document.querySelector("[data-hoopradar='vs-spinner']");
afterEach(() => { document.body.innerHTML = ""; });

describe("showVsSpinner", () => {
  it("puts a ring around Yahoo's vs badge and takes it away again", () => {
    document.body.innerHTML = `<table><tr><th><div><div class="badge" style="line-height: 20px">vs</div></div></th></tr></table>`;
    const badge = document.querySelector(".badge") as HTMLElement;
    const stop = showVsSpinner(document);
    expect(ring()).not.toBeNull();
    expect(badge.contains(ring())).toBe(true);
    expect(badge.style.position).toBe("relative");
    stop();
    expect(ring()).toBeNull();
    expect(badge.style.position).toBe("");
    expect(badge.textContent).toBe("vs");
  });

  it("does nothing when the page has no vs badge", () => {
    document.body.innerHTML = `<div>versus</div>`;
    const stop = showVsSpinner(document);
    expect(ring()).toBeNull();
    expect(() => stop()).not.toThrow();
  });
});
