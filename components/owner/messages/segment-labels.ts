import type { ShopCopy } from "@/lib/i18n/v2";

/**
 * Seeded People segments are code-defined (`lib/db/queries/segments.ts`); their
 * stored `name` is the internal camelCase key, which must never reach an owner
 * surface (D2 §12 never-see list, DESIGN-QA P1-3).
 *
 * The Messages composer receives saved + seeded segments from the page, so the
 * page maps a seeded key to the approved deck label *before* the client island
 * renders it. Shared/personal segments keep the name their author chose.
 */
const SEEDED_SEGMENT_LABELS: Record<string, (copy: ShopCopy) => string> = {
  expiring12: (copy) => copy.segments.seeded.expiring12,
  notContacted24: (copy) => copy.segments.seeded.notContacted24,
  returnedNotBought: (copy) => copy.segments.seeded.returnedNotBought,
  consentedWhatsapp: (copy) => copy.segments.seeded.consentedWhatsapp,
  bought: (copy) => copy.segments.seeded.bought,
  new: (copy) => copy.segments.seeded.new,
  // Home-only chip: the deck already names it «وعود اليوم».
  promisesToday: (copy) => copy.today.counter.promises,
};

export function seededSegmentLabel(
  copy: ShopCopy,
  key: string | null | undefined,
): string | null {
  if (!key) return null;
  const label = SEEDED_SEGMENT_LABELS[key];
  return label ? label(copy) : null;
}

/**
 * The one label a segment option may show: the deck label for a seeded row,
 * the saved name otherwise. Never the internal key.
 */
export function segmentOptionName(
  copy: ShopCopy,
  segment: { name: string; seeded: boolean; key: string | null },
): string {
  const seededLabel = segment.seeded ? seededSegmentLabel(copy, segment.key) : null;
  return seededLabel ?? segment.name;
}
