import { describe, expect, it } from "vitest";
import { getInitials } from "@/lib/initials";

describe("getInitials", () => {
  it("uses the first and last word", () => {
    expect(getInitials("Jamir Hossain")).toBe("JH");
    expect(getInitials("  mary jane  watson ")).toBe("MW");
  });

  it("uses one letter for a single name and a mark for no name", () => {
    expect(getInitials("Jamir")).toBe("J");
    expect(getInitials("   ")).toBe("?");
  });

  it("handles Bangla names", () => {
    expect(getInitials("জামির হোসেন")).toBe("জহ");
  });
});
