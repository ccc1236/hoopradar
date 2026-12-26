const RING_ATTR = "vs-spinner";

/** Yahoo's round "vs" badge between the two teams' scores, found by its text (Yahoo renames classes). */
function findVsBadge(doc: Document): HTMLElement | null {
  for (const el of Array.from(doc.querySelectorAll<HTMLElement>("th div, td div"))) {
    if (el.children.length === 0 && el.textContent?.trim() === "vs") return el;
  }
  return null;
}

/**
 * Spins a ring around Yahoo's "vs" badge while the forecast loads. Styles are inline and the spin uses
 * the Web Animations API, so nothing is added to Yahoo's stylesheets. Returns a function that removes it.
 */
export function showVsSpinner(doc: Document): () => void {
  const badge = findVsBadge(doc);
  if (!badge) return () => {};
  const oldPosition = badge.style.position;
  badge.style.position = "relative";
  const ring = doc.createElement("span");
  ring.dataset.hoopradar = RING_ATTR;
  ring.setAttribute("aria-hidden", "true");
  Object.assign(ring.style, {
    position: "absolute", inset: "-4px", borderRadius: "50%", pointerEvents: "none", boxSizing: "border-box",
    border: "2.5px solid rgba(59,110,168,.18)", borderTopColor: "#3b6ea8",
  });
  badge.appendChild(ring);
  const spin = typeof ring.animate === "function"
    ? ring.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], { duration: 900, iterations: Infinity })
    : null;
  return () => {
    spin?.cancel();
    ring.remove();
    badge.style.position = oldPosition;
  };
}
