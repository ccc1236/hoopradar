import { describe, expect, it } from "vitest";
import { pinnedPlacement } from "../../src/ui/radarPlacement.js";

describe("pinnedPlacement", () => {
  it("grows right when there is room", () => {
    expect(pinnedPlacement(100, 1400)).toEqual({ layout: "landscape", left: 100 });
  });
  it("grows left when the right side is too tight", () => {
    expect(pinnedPlacement(1000, 1400)).toEqual({ layout: "landscape", left: 692 });
  });
  it("stays portrait when neither side fits", () => {
    expect(pinnedPlacement(200, 680)).toEqual({ layout: "portrait", left: 200 });
  });
  it("treats the 8px edge margin as the limit", () => {
    expect(pinnedPlacement(732, 1400).layout).toBe("landscape");
    expect(pinnedPlacement(732, 1400).left).toBe(732);
    expect(pinnedPlacement(733, 1400).left).toBe(425);
  });
});
