import { describe, expect, it, vi } from "vitest";

import { motionAllowed, glideToPinned, fadeOutAndRemove } from "../../src/ui/radar-glide.js";

describe("radar glide", () => {
  it("motion is off when the user asks for reduced motion", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce") }));
    Element.prototype.animate = vi.fn() as never;
    expect(motionAllowed()).toBe(false);
    vi.unstubAllGlobals();
    delete (Element.prototype as { animate?: unknown }).animate; // jsdom has none; keep later tests motion-free
  });

  it("motion is off without the Web Animations API (jsdom)", () => {
    expect(motionAllowed()).toBe(false);
  });

  it("without motion, glideToPinned just applies the pinned layout", async () => {
    const host = document.createElement("div");
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = '<div class="slab"></div>';
    const apply = vi.fn();
    await glideToPinned(root, apply);
    expect(apply).toHaveBeenCalledOnce();
  });

  it("without motion, fadeOutAndRemove removes the host at once", async () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    await fadeOutAndRemove(host);
    expect(host.isConnected).toBe(false);
  });
  it("a fading card stops catching the mouse straight away", () => {
    Element.prototype.animate = vi.fn(() => ({ finished: new Promise(() => {}), cancel() {} })) as never;
    try {
      const host = document.createElement("div");
      document.body.appendChild(host);
      void fadeOutAndRemove(host);
      expect(host.style.pointerEvents).toBe("none");
      expect(host.isConnected).toBe(true);
    } finally {
      delete (Element.prototype as { animate?: unknown }).animate;
    }
  });
  it("a card closed mid-glide freezes where it is instead of jumping to its end shape", () => {
    Element.prototype.animate = vi.fn(() => ({ finished: new Promise(() => {}), cancel() {} })) as never;
    const running = { pause: vi.fn(), cancel: vi.fn() };
    try {
      const host = document.createElement("div");
      const root = host.attachShadow({ mode: "open" });
      root.innerHTML = '<div class="slab"></div>';
      (root.querySelector(".slab") as HTMLElement & { getAnimations: unknown }).getAnimations = () => [running] as unknown as Animation[];
      document.body.appendChild(host);
      void fadeOutAndRemove(host);
      expect(running.pause).toHaveBeenCalled();
      expect(running.cancel).not.toHaveBeenCalled();
    } finally {
      delete (Element.prototype as { animate?: unknown }).animate;
    }
  });
});
