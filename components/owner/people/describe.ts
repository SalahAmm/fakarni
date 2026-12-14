import type { FilterRule } from "@/lib/db/queries/segments";
import { formatHours } from "@/lib/i18n/v2/format";
import type { Locale } from "@/lib/domain/locales";

import type { PeopleLabels } from "@/components/owner/people/types";

/** Sentence a non-technical owner can read: «الهدية: يخلص قريب». */
export function describeRule(
  labels: PeopleLabels,
  rule: FilterRule,
  locale: Locale,
): string | null {
  const filters = labels.filters;
  switch (rule.field) {
    case "stage":
      return `${filters.field.stage}: ${
        rule.value === "buyer" ? filters.stage.buyer : filters.stage.visitor
      }`;
    case "gift": {
      const giftLabel =
        rule.value === "active"
          ? filters.gift.remaining
          : rule.value === "expiring" || rule.value === "expired" || rule.value === "used" || rule.value === "none"
            ? filters.gift[rule.value]
            : filters.gift.none;
      return `${filters.field.gift}: ${giftLabel}`;
    }
    case "outcome": {
      const outcomeLabel =
        rule.value === "returned"
          ? filters.outcome.returned
          : rule.value === "bought"
            ? filters.outcome.bought
            : rule.value === "lost"
              ? filters.outcome.lost
              : filters.outcome.none;
      return `${filters.field.outcome}: ${rule.op === "none" ? filters.outcome.none : outcomeLabel}`;
    }
    case "consent":
      return `${filters.field.consent}: ${
        rule.value === "transactional_whatsapp"
          ? filters.consent.transactional
          : rule.value === "marketing_whatsapp" || rule.value === "marketing_push"
            ? filters.consent.marketing
            : filters.consent.none
      }`;
    case "lastContact":
      if (rule.op === "never") return `${filters.field.lastContact}: ${filters.lastContact.never}`;
      if (rule.op === "withinHours") {
        return `${filters.field.lastContact}: ${filters.lastContact.lessThan.replace(
          "{hours}",
          formatHours(locale, rule.value ?? 1),
        )}`;
      }
      return `${filters.field.lastContact}: ${filters.lastContact.moreThan.replace(
        "{days}",
        formatHours(locale, rule.value ?? 24),
      )}`;
    case "promise":
      return `${filters.field.promise}: ${
        rule.op === "today"
          ? filters.promise.today
          : rule.op === "upcoming"
            ? filters.promise.upcoming
            : filters.promise.none
      }`;
    case "tag":
      return `${filters.field.tags}: ${rule.value}`;
    case "created":
      // v1 exposes visit date with a day-only sentence; the {days} unit lives
      // in the deck for the FilterSheet copy pass (TODO E1/D2 copy).
      return `${filters.field.visitDate}: ${
        typeof rule.value === "number"
          ? filters.visitDate.within.replace("{days}", String(rule.value))
          : filters.visitDate.before.replace("{date}", String(rule.value))
      }`;
    case "search":
      return null;
    default:
      return null;
  }
}

export function ruleKey(rule: FilterRule): string {
  return JSON.stringify(rule);
}

export function fillCount(template: string, n: number): string {
  return template.replace("{n}", String(n));
}
