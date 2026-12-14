import { describe, expect, it } from "vitest";

import { formatMinutes } from "@/lib/i18n/v2";

describe("formatMinutes", () => {
  it("uses the Arabic singular, dual and plural", () => {
    expect(formatMinutes("ar", 1)).toBe("دقيقة");
    expect(formatMinutes("ar", 2)).toBe("دقيقتين");
    expect(formatMinutes("ar", 3)).toBe("3 دقائق");
    expect(formatMinutes("ar", 10)).toBe("10 دقائق");
    expect(formatMinutes("ar", 11)).toBe("11 دقيقة");
    expect(formatMinutes("ar", 60)).toBe("60 دقيقة");
  });

  it("rounds up partial minutes and never returns zero", () => {
    expect(formatMinutes("ar", 0)).toBe("دقيقة");
    expect(formatMinutes("ar", 1.2)).toBe("دقيقتين");
  });

  it("uses the French minute label", () => {
    expect(formatMinutes("fr", 1)).toBe("1 min");
    expect(formatMinutes("fr", 15)).toBe("15 min");
  });
});
