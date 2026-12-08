import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { LOGO_SVG, logoDataUrl } from "../../src/ui/share-logo.js";

describe("share logo", () => {
  it("the inlined logo matches site/favicon.svg", () => {
    // Git may check the file out with CRLF on Windows; the content is what matters.
    const file = readFileSync(resolve(__dirname, "../../site/favicon.svg"), "utf8").replace(/\r/g, "");
    expect(LOGO_SVG).toBe(file);
    expect(logoDataUrl().startsWith("data:image/svg+xml;charset=utf-8,%3Csvg")).toBe(true);
  });
});
