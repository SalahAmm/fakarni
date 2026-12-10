import { describe, expect, it } from "vitest";

import {
  createCardToken,
  createReferralCode,
  isWellFormedCardToken,
  normalizeReferralCode,
} from "@/lib/domain/codes";
import { formatDzd, formatNumber, parseAmountDa } from "@/lib/domain/money";
import { normalizeAlgerianPhone, formatAlgerianPhoneLocal } from "@/lib/domain/phone";
import { pointsForPurchase, canRedeemPoints } from "@/lib/domain/points";
import { renderTemplate } from "@/lib/domain/templates";
import { isQuietHour, isBirthdayToday, localDateKey } from "@/lib/domain/time";
import {
  isExpiryReminderDue,
  isNudgeDue,
  voucherState,
} from "@/lib/domain/vouchers";
import { buildCsv, buildVCard } from "@/lib/domain/exports";

describe("Algerian phone normalization", () => {
  it.each([
    ["0555123456", "+213555123456"],
    ["05 55 12 34 56", "+213555123456"],
    ["+213 555 12 34 56", "+213555123456"],
    ["00213555123456", "+213555123456"],
    ["213555123456", "+213555123456"],
    ["0661234567", "+213661234567"],
    ["0771234567", "+213771234567"],
  ])("normalizes %s", (input, expected) => {
    expect(normalizeAlgerianPhone(input)).toBe(expected);
  });

  it("rejects landlines and junk", () => {
    expect(normalizeAlgerianPhone("0212345678")).toBeNull();
    expect(normalizeAlgerianPhone("12345")).toBeNull();
    expect(normalizeAlgerianPhone("")).toBeNull();
  });

  it("formats locally", () => {
    expect(formatAlgerianPhoneLocal("+213555123456")).toBe("05 55 12 34 56");
  });
});

describe("money", () => {
  it("formats with spaces and DA", () => {
    expect(formatNumber(47000)).toBe("47 000");
    expect(formatDzd(47000, "ar")).toBe("47 000\u00a0دج");
    expect(formatDzd(47000, "fr")).toBe("47 000\u00a0DA");
  });

  it("parses Algerian owner input", () => {
    expect(parseAmountDa("42.000")).toBe(42000);
    expect(parseAmountDa("42 000")).toBe(42000);
    expect(parseAmountDa("٤٢٠٠٠")).toBe(42000);
    expect(parseAmountDa("0")).toBeNull();
    expect(parseAmountDa("abc")).toBeNull();
  });
});

describe("points", () => {
  it("awards per 100 DA", () => {
    expect(pointsForPurchase(42000, 1)).toBe(420);
    expect(pointsForPurchase(42999, 1)).toBe(429);
    expect(pointsForPurchase(42000, 0)).toBe(0);
  });

  it("cannot redeem more than the balance", () => {
    expect(canRedeemPoints(420, 300)).toBe(true);
    expect(canRedeemPoints(420, 500)).toBe(false);
  });
});

describe("vouchers and time", () => {
  const issued = new Date("2026-12-10T10:00:00Z");

  it("tracks voucher state", () => {
    expect(voucherState({ issuedAt: issued, expiresAt: new Date(issued.getTime() + 1000), usedAt: null }, issued)).toBe("active");
    expect(voucherState({ issuedAt: issued, expiresAt: new Date(issued.getTime() + 1000), usedAt: new Date() }, issued)).toBe("used");
    expect(voucherState({ issuedAt: issued, expiresAt: new Date(issued.getTime() - 1000), usedAt: null }, issued)).toBe("expired");
  });

  it("calculates nudge and expiry windows", () => {
    expect(isNudgeDue(issued, new Date(issued.getTime() + 2 * 3600000))).toBe(false);
    expect(isNudgeDue(issued, new Date(issued.getTime() + 4 * 3600000))).toBe(true);
    expect(isNudgeDue(issued, new Date(issued.getTime() + 25 * 3600000))).toBe(false);
    expect(isExpiryReminderDue(new Date(issued.getTime() + 10 * 3600000), issued)).toBe(true);
    expect(isExpiryReminderDue(new Date(issued.getTime() + 30 * 3600000), issued)).toBe(false);
  });

  it("implements quiet hours", () => {
    expect(isQuietHour("2026-12-10T22:00:00+01:00", 21, 9)).toBe(true);
    expect(isQuietHour("2026-12-10T03:00:00+01:00", 21, 9)).toBe(true);
    expect(isQuietHour("2026-12-10T12:00:00+01:00", 21, 9)).toBe(false);
  });

  it("handles birthdays", () => {
    expect(isBirthdayToday(4, 12, "2026-04-12T10:00:00+01:00")).toBe(true);
    expect(isBirthdayToday(4, 12, "2026-04-13T10:00:00+01:00")).toBe(false);
    expect(isBirthdayToday(2, 29, "2027-03-01T10:00:00+01:00")).toBe(true);
  });

  it("uses an Algiers date key", () => {
    expect(localDateKey("2026-12-10T23:30:00+01:00")).toBe("2026-12-10");
    expect(localDateKey("2026-12-11T00:30:00+01:00")).toBe("2026-12-11");
  });
});

describe("templates and codes", () => {
  it("renders placeholders", () => {
    expect(renderTemplate("مرحبا {name} في {shop}", { name: "أمينة", shop: "MyLife" })).toBe(
      "مرحبا أمينة في MyLife",
    );
    expect(renderTemplate("hello {unknown}", {})).toBe("hello {unknown}");
  });

  it("creates safe opaque codes", () => {
    const token = createCardToken();
    expect(token).toHaveLength(16);
    expect(isWellFormedCardToken(token)).toBe(true);
    expect(createReferralCode()).toHaveLength(6);
    expect(normalizeReferralCode(" amina7 ")).toBe("AMINA7");
    expect(normalizeReferralCode("!!")).toBeNull();
  });
});

describe("exports", () => {
  it("escapes and folds vCards", () => {
    const vcf = buildVCard([
      {
        name: "أمينة بن علي",
        phone: "+213555123456",
        organization: "MyLifeMattress",
        note: "Visitor, VIP: AMINA7",
      },
    ]);
    expect(vcf).toContain("BEGIN:VCARD");
    expect(vcf).toContain("FN;CHARSET=UTF-8:");
    expect(vcf).toContain("TEL;TYPE=CELL:+213555123456");
    expect(vcf).toContain("END:VCARD\r\n");
  });

  it("guards CSV formula injection and quoting", () => {
    const csv = buildCsv(["Name", "Note"], [["=cmd", 'a,b"c']]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("'=cmd");
    expect(csv).toContain('"a,b""c"');
  });
});
