/**
 * The glide from the hover preview to the pinned radar card, plus the row
 * drop-in and the closing fade (see the 2026-12-05 radar card design).
 * Everything is skipped when the user asks for reduced motion.
 */

const SPRING = "cubic-bezier(.22,1.18,.36,1)";
const SHAPE_MS = 560;
const SHEEN_DELAY_MS = 120;
const SHEEN_MS = 900;
const POP_DELAY_MS = 260;
const POP_MS = 420;
const ROWS_DELAY_MS = 300;
const ROW_MS = 260;
const ROW_STAGGER_MS = 55;
const BAR_LAG_MS = 80;
const BAR_MS = 420;
const COUNT_MS = 450;
const FADE_MS = 150;

export function motionAllowed(): boolean {
  if (typeof Element === "undefined" || typeof Element.prototype.animate !== "function") return false;
  const mm = (globalThis as { matchMedia?: (q: string) => { matches: boolean } }).matchMedia;
  return !(typeof mm === "function" && mm("(prefers-reduced-motion: reduce)").matches);
}

function countUp(el: HTMLElement, to: number, delayMs: number): void {
  const sign = (v: number): string => (v > 0 ? "+" : "") + v;
  el.textContent = sign(0);
  setTimeout(() => {
    const t0 = performance.now();
    const step = (t: number): void => {
      const k = Math.min(1, (t - t0) / COUNT_MS);
      el.textContent = sign(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, delayMs);
}

/** Moves table rows drop in one by one; bars grow from the centre line and numbers count up. */
export function dropInRows(root: ShadowRoot, delayMs: number): void {
  if (!motionAllowed()) return;
  const rows = Array.from(root.querySelectorAll<HTMLElement>('tr[data-role="move"]'));
  rows.forEach((tr, i) => {
    const d = delayMs + i * ROW_STAGGER_MS;
    tr.animate([{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "none" }],
      { duration: ROW_MS, delay: d, easing: "ease-out", fill: "backwards" });
    const bar = tr.querySelector<HTMLElement>(".bar i");
    const label = tr.querySelector<HTMLElement>(".bar b");
    if (bar) {
      bar.style.transformOrigin = bar.classList.contains("p") ? "left" : "right";
      bar.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }],
        { duration: BAR_MS, delay: d + BAR_LAG_MS, easing: SPRING, fill: "backwards" });
    }
    const to = Number(label?.dataset["v"]);
    if (label && Number.isFinite(to)) countUp(label, to, d + BAR_LAG_MS);
  });
  const foot = root.querySelector<HTMLElement>('[data-role="foot"]');
  foot?.animate([{ opacity: 0 }, { opacity: 1 }],
    { duration: 250, delay: delayMs + rows.length * ROW_STAGGER_MS + BAR_LAG_MS, fill: "backwards" });
}

function sweepSheen(slab: HTMLElement): void {
  const clip = document.createElement("div");
  clip.style.cssText = "position:absolute;inset:0;border-radius:16px;overflow:hidden;pointer-events:none;";
  const band = document.createElement("div");
  band.style.cssText = "position:absolute;top:-20%;bottom:-20%;width:40%;left:0;transform:skewX(-18deg);" +
    "background:linear-gradient(90deg,transparent,rgba(255,255,255,.55),transparent);opacity:0;";
  clip.appendChild(band);
  slab.appendChild(clip);
  const a = band.animate([{ left: "-60%", opacity: 1 }, { left: "130%", opacity: 0 }],
    { duration: SHEEN_MS, delay: SHEEN_DELAY_MS, easing: "ease-out" });
  a.finished.then(() => clip.remove(), () => clip.remove());
}

/**
 * Measures the slab, verdict and radar window, applies the pinned layout,
 * measures again and animates the difference (FLIP), then plays the sheen,
 * grade pop and row drop-in. Without motion it only applies the layout.
 */
export async function glideToPinned(root: ShadowRoot, applyPinned: () => void): Promise<void> {
  const slab = root.querySelector<HTMLElement>(".slab");
  if (!motionAllowed() || !slab) { applyPinned(); return; }
  const parts = ['[data-role="verdict"]', '[data-role="window"]']
    .map((s) => root.querySelector<HTMLElement>(s))
    .filter((e): e is HTMLElement => e !== null);

  const s0 = slab.getBoundingClientRect();
  const p0 = parts.map((p) => p.getBoundingClientRect());
  applyPinned();
  const s1 = slab.getBoundingClientRect();
  const dx = s0.left - s1.left;
  const dy = s0.top - s1.top;

  const shape = slab.animate(
    [{ width: `${s0.width}px`, height: `${s0.height}px`, transform: `translate(${dx}px, ${dy}px)` },
     { width: `${s1.width}px`, height: `${s1.height}px`, transform: "none" }],
    { duration: SHAPE_MS, easing: SPRING });
  parts.forEach((p, i) => {
    const r1 = p.getBoundingClientRect();
    const r0 = p0[i]!;
    p.animate([{ transform: `translate(${r0.left - r1.left - dx}px, ${r0.top - r1.top - dy}px)` }, { transform: "none" }],
      { duration: SHAPE_MS, easing: SPRING });
  });
  sweepSheen(slab);
  root.querySelector<HTMLElement>(".grade")?.animate(
    [{ transform: "scale(1)" }, { transform: "scale(1.14)" }, { transform: "scale(1)" }],
    { duration: POP_MS, delay: POP_DELAY_MS, easing: "ease-out" });
  dropInRows(root, ROWS_DELAY_MS);
  await shape.finished.catch(() => undefined);
}

/** Fades the card out and removes it; removes at once without motion. */
export async function fadeOutAndRemove(host: HTMLElement): Promise<void> {
  if (!motionAllowed()) { host.remove(); return; }
  // Let the pointer reach the table (and the next player) while this fades.
  host.style.pointerEvents = "none";
  host.shadowRoot?.querySelector(".slab")?.getAnimations({ subtree: true }).forEach((a) => a.pause()); // freeze in place, do not jump to the end shape
  const fade = host.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, easing: "ease-out", fill: "forwards" });
  await fade.finished.catch(() => undefined);
  host.remove();
}
