"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Tag as TagIcon, X } from "lucide-react";

import { Sheet } from "@/components/system/sheet";
import { describeRule } from "@/components/owner/people/describe";
import { prepareFilterAction, saveSegmentAction } from "@/lib/actions/segments";
import type {
  FilterGroup,
  FilterRule,
  SegmentErrorCode,
} from "@/lib/db/queries/segments";
import { formatHours } from "@/lib/i18n/v2/format";
import type { Locale } from "@/lib/domain/locales";

import type { PeopleLabels, PeopleTag } from "@/components/owner/people/types";

/**
 * Sentence-builder filter sheet (D2 §4): field → answer, no operator jargon.
 *
 * The draft AST never touches SQL: it is posted to `prepareFilterAction`, which
 * validates it server-side, counts it and returns the bookmarkable `/shop/people`
 * href. That keeps the count authoritative and the URL the single source of
 * truth after Apply.
 */

const MAX_RULES = 10;

type Field = "gift" | "outcome" | "consent" | "lastContact" | "tags";

function plainRule(rule: FilterRule): FilterRule {
  return rule;
}

export function FilterSheet({
  open,
  onOpenChange,
  labels,
  locale,
  filter,
  tags,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  labels: PeopleLabels;
  locale: Locale;
  filter: FilterGroup;
  tags: PeopleTag[];
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<FilterGroup>(filter);
  const [field, setField] = useState<Field>("gift");
  const [hours, setHours] = useState(6);
  const [count, setCount] = useState<number | null>(null);
  const [countError, setCountError] = useState(false);
  const [errorCode, setErrorCode] = useState<SegmentErrorCode | null>(null);
  const [saveName, setSaveName] = useState("");
  const [share, setShare] = useState(false);
  const [saving, startSaving] = useTransition();
  const [saved, setSaved] = useState(false);
  const [applying, startApplying] = useTransition();
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Re-sync the draft when the URL filter changes underneath an open sheet, and
  // reset it each time the sheet opens. Adjusting state during render (guarded
  // by the previous prop snapshot) is React's documented alternative to an
  // effect here, and avoids the cascading re-render that
  // `react-hooks/set-state-in-effect` flags.
  const filterKey = JSON.stringify(filter);
  const [synced, setSynced] = useState({ filterKey, open });
  if (synced.filterKey !== filterKey || synced.open !== open) {
    setSynced({ filterKey, open });
    setDraft(filter);
  }

  useEffect(() => {
    if (!open) return;
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => {
      let cancelled = false;
      void prepareFilterAction({ filter: draft })
        .then((result) => {
          if (cancelled) return;
          if (result.ok) {
            setCount(result.count);
            setCountError(false);
          } else {
            setCount(null);
            setCountError(true);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setCount(null);
            setCountError(true);
          }
        });
      return () => {
        cancelled = true;
      };
    }, 300);
    return () => {
      if (debounce.current) clearTimeout(debounce.current);
    };
  }, [draft, open]);

  const totalRules =
    draft.rules.length + (draft.groups ?? []).reduce((sum, group) => sum + group.rules.length, 0);

  const addRule = useCallback(
    (rule: FilterRule) => {
      setDraft((current) => {
        if (current.rules.length + 1 > MAX_RULES) return current;
        return { ...current, rules: [...current.rules, plainRule(rule)] };
      });
    },
    [],
  );

  const removeRule = (index: number) => {
    setDraft((current) => ({ ...current, rules: current.rules.filter((_, i) => i !== index) }));
  };

  const apply = () => {
    startApplying(async () => {
      const result = await prepareFilterAction({ filter: draft });
      if (!result.ok) {
        setErrorCode(result.error);
        return;
      }
      setErrorCode(null);
      onOpenChange(false);
      router.push(result.href);
      router.refresh();
    });
  };

  const save = () => {
    startSaving(async () => {
      const result = await saveSegmentAction({ name: saveName, filter: draft, shared: share });
      if (!result.ok) {
        setErrorCode(result.error);
        return;
      }
      setErrorCode(null);
      setSaveName("");
      setSaved(true);
      router.refresh();
    });
  };

  const errorText = errorCode
    ? errorCode === "duplicate"
      ? labels.tags.duplicate
      : errorCode === "max_segments"
        ? labels.segments.max
        : errorCode === "share_owner_only"
          ? labels.segments.shareOwnerOnly
          : errorCode === "denied"
            ? labels.bulk.denied
            : labels.errors.generic
    : null;

  const fieldOptions: Array<[Field, string]> = [
    ["gift", labels.filters.field.gift],
    ["outcome", labels.filters.field.outcome],
    ["consent", labels.filters.field.consent],
    ["lastContact", labels.filters.field.lastContact],
    ["tags", labels.filters.field.tags],
  ];

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={labels.filters.title}
      description={
        draft.rules.length > 0 ? (
          <button
            type="button"
            onClick={() => setDraft({ match: "all", rules: [] })}
            className="text-footnote font-semibold text-brand"
          >
            {labels.filters.clearAll}
          </button>
        ) : null
      }
      footer={
        <div className="space-y-2">
          {errorText ? (
            <p role="alert" className="text-footnote font-medium text-destructive">
              {errorText}
            </p>
          ) : null}
          <div className="flex items-stretch gap-2">
            <button
              type="button"
              onClick={apply}
              disabled={applying}
              className="inline-flex h-12 flex-1 items-center justify-center rounded-[14px] bg-primary text-callout font-semibold text-primary-foreground active:bg-primary-pressed disabled:opacity-60"
            >
              {applying
                ? labels.filters.apply
                : count !== null
                  ? labels.filters.applyCount.replace("{n}", String(count))
                  : countError
                    ? labels.filters.apply
                    : labels.filters.apply}
            </button>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="inline-flex h-12 items-center justify-center rounded-[14px] bg-fill px-4 text-callout font-semibold text-foreground active:bg-overlay-press"
            >
              {labels.sheet.close}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          {(["all", "any"] as const).map((match) => {
            const active = draft.match === match;
            return (
              <button
                key={match}
                type="button"
                aria-pressed={active}
                onClick={() => setDraft((current) => ({ ...current, match }))}
                className={`inline-flex h-9 items-center rounded-full px-3 text-footnote font-semibold ${
                  active
                    ? "bg-primary text-primary-foreground"
                    : "bg-fill text-foreground/70 active:bg-overlay-press"
                }`}
              >
                {match === "all" ? labels.filters.matchAll : labels.filters.matchAny}
              </button>
            );
          })}
        </div>

        {draft.rules.length === 0 ? (
          <p className="text-footnote text-muted-foreground">{labels.filters.empty}</p>
        ) : (
          <ul className="space-y-1.5">
            {draft.rules.map((rule, index) => (
              <li key={`${JSON.stringify(rule)}-${index}`}>
                <span className="flex min-h-11 items-center gap-2 rounded-[12px] bg-fill px-3 py-2">
                  <span className="min-w-0 flex-1 text-callout font-medium text-foreground">
                    {rule.field === "search"
                      ? `«${rule.value}»`
                      : (describeRule(labels, rule, locale) ?? "")}
                  </span>
                  <button
                    type="button"
                    aria-label={labels.filters.remove}
                    onClick={() => removeRule(index)}
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground active:bg-overlay-press"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}

        <section aria-label={labels.filters.addRule} className="space-y-2">
          <p className="text-footnote font-semibold text-muted-foreground">
            {labels.filters.addRule}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {fieldOptions.map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={field === key}
                onClick={() => setField(key)}
                className={`inline-flex h-9 items-center rounded-full px-3 text-footnote font-semibold ${
                  field === key
                    ? "bg-brand-soft text-brand-soft-foreground"
                    : "bg-fill text-foreground/70 active:bg-overlay-press"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {field === "gift" ? (
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["remaining", "active"],
                  ["expiring", "expiring"],
                  ["expired", "expired"],
                  ["used", "used"],
                  ["none", "none"],
                ] as const
              ).map(([labelKey, value]) => (
                <OptionButton
                  key={value}
                  label={labels.filters.gift[labelKey]}
                  onClick={() => addRule({ field: "gift", op: "is", value })}
                />
              ))}
            </div>
          ) : null}

          {field === "outcome" ? (
            <div className="flex flex-wrap gap-1.5">
              <OptionButton
                label={labels.filters.outcome.returned}
                onClick={() => addRule({ field: "outcome", op: "lastIs", value: "returned" })}
              />
              <OptionButton
                label={labels.filters.outcome.bought}
                onClick={() => addRule({ field: "outcome", op: "lastIs", value: "bought" })}
              />
              <OptionButton
                label={labels.filters.outcome.lost}
                onClick={() => addRule({ field: "outcome", op: "lastIs", value: "lost" })}
              />
              <OptionButton
                label={labels.filters.outcome.none}
                onClick={() => addRule({ field: "outcome", op: "none" })}
              />
            </div>
          ) : null}

          {field === "consent" ? (
            <div className="flex flex-wrap gap-1.5">
              <OptionButton
                label={labels.filters.consent.transactional}
                onClick={() =>
                  addRule({ field: "consent", op: "is", value: "transactional_whatsapp" })
                }
              />
              <OptionButton
                label={labels.filters.consent.marketing}
                onClick={() =>
                  addRule({ field: "consent", op: "is", value: "marketing_whatsapp" })
                }
              />
              <OptionButton
                label={labels.filters.consent.none}
                onClick={() => addRule({ field: "consent", op: "is", value: "none" })}
              />
            </div>
          ) : null}

          {field === "lastContact" ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={hours}
                  onChange={(event) =>
                    setHours(Math.max(1, Math.min(720, Number(event.target.value) || 1)))
                  }
                  aria-label={labels.filters.field.lastContact}
                  className="h-11 w-20 rounded-[12px] border border-separator bg-card px-3 text-body text-foreground outline-none focus-visible:border-brand"
                />
                <span className="text-footnote text-muted-foreground">
                  {formatHours(locale, hours)}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <OptionButton
                  label={labels.filters.lastContact.lessThan.replace(
                    "{hours}",
                    formatHours(locale, hours),
                  )}
                  onClick={() =>
                    addRule({ field: "lastContact", op: "withinHours", value: hours })
                  }
                />
                <OptionButton
                  label={labels.filters.lastContact.moreThan.replace(
                    "{days}",
                    formatHours(locale, hours),
                  )}
                  onClick={() =>
                    addRule({ field: "lastContact", op: "olderThanHours", value: hours })
                  }
                />
                <OptionButton
                  label={labels.filters.lastContact.never}
                  onClick={() => addRule({ field: "lastContact", op: "never" })}
                />
              </div>
            </div>
          ) : null}

          {field === "tags" ? (
            tags.length === 0 ? (
              <p className="text-footnote text-muted-foreground">{labels.tags.empty}</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <OptionButton
                    key={tag.id}
                    icon
                    label={tag.name}
                    onClick={() => addRule({ field: "tag", op: "has", value: tag.name })}
                  />
                ))}
              </div>
            )
          ) : null}

          {totalRules >= MAX_RULES ? (
            <p className="text-caption text-muted-foreground">{labels.filters.maxRules}</p>
          ) : null}
          {saved ? (
            <p role="status" className="text-caption font-medium text-success">
              {labels.segments.saved}
            </p>
          ) : null}
        </section>

        <section aria-label={labels.segments.save} className="space-y-2 border-t border-separator pt-3">
          <p className="text-footnote font-semibold text-muted-foreground">
            {labels.segments.save}
          </p>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={saveName}
              onChange={(event) => setSaveName(event.target.value)}
              maxLength={60}
              placeholder={labels.segments.saveName}
              aria-label={labels.segments.saveName}
              className="h-11 min-w-0 flex-1 rounded-[12px] border border-separator bg-card px-3 text-body text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-brand"
            />
            <button
              type="button"
              onClick={save}
              disabled={saving || !saveName.trim() || draft.rules.length === 0}
              className="inline-flex h-11 items-center rounded-[12px] bg-fill px-3 text-footnote font-semibold text-foreground active:bg-overlay-press disabled:opacity-50"
            >
              {saving ? labels.loading : labels.segments.save}
            </button>
          </div>
          <label className="flex min-h-11 items-center gap-2 text-footnote text-foreground">
            <input
              type="checkbox"
              checked={share}
              onChange={(event) => setShare(event.target.checked)}
              className="size-5"
            />
            {labels.segments.share}
          </label>
        </section>
      </div>
    </Sheet>
  );
}

function OptionButton({
  label,
  icon = false,
  onClick,
}: {
  label: string;
  icon?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-11 items-center gap-1.5 rounded-full border border-separator bg-card px-3 text-footnote font-semibold text-foreground active:bg-overlay-press"
    >
      {icon ? <TagIcon className="size-4" aria-hidden="true" /> : <Plus className="size-4" aria-hidden="true" />}
      {label}
    </button>
  );
}
