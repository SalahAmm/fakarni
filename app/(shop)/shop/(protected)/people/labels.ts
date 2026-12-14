import type { Locale } from "@/lib/domain/locales";
import { getShopCopy } from "@/lib/i18n/v2";

import type { PeopleLabels } from "@/components/owner/people/types";

/**
 * Server-side label assembly for the People surface.
 *
 * All strings come from the approved shop deck (`lib/i18n/v2/shop.ts` and the
 * merged messages deck): nothing in the client islands is hard-coded. The
 * islands receive one flat `PeopleLabels` object instead of importing the
 * dictionary, so the client bundle only ships the labels this screen renders.
 */
export function buildPeopleLabels(locale: Locale): PeopleLabels {
  const copy = getShopCopy(locale);
  const filters = copy.filters;
  const messages = copy.messages;
  return {
    title: copy.visitors.title,
    search: copy.visitors.search,
    searchPlaceholder: copy.visitors.searchPlaceholder,
    clear: copy.visitors.clear,
    loadMore: copy.visitors.loadMore,
    loadError: copy.people.loadError,
    loading: copy.people.loading,
    empty: copy.empty.people,
    filteredEmpty: copy.people.filteredEmpty,
    filteredEmptyCta: copy.people.filteredEmptyCta,
    selectHint: copy.people.selectHint,
    testBadge: copy.people.testBadge,
    // Counter sees a read-only People list (ADR 0010); reuse the existing deck
    // cue instead of adding a copy leaf.
    readOnlyCue: copy.flags.readOnly,
    chips: {
      all: copy.people.chip.all,
      contact: copy.people.chip.contact,
      expiring: copy.people.chip.expiring,
      bought: copy.people.chip.bought,
      returned: copy.people.chip.returned,
      consent: copy.people.chip.consent,
      addFilter: copy.people.chip.addFilter,
    },
    filters: {
      title: filters.title,
      apply: filters.apply,
      applyCount: filters.applyCount,
      clearAll: filters.clearAll,
      remove: filters.remove,
      matchAll: filters.matchAll,
      matchAny: filters.matchAny,
      maxRules: filters.maxRules,
      addRule: filters.addRule,
      empty: filters.empty,
      field: {
        gift: filters.field.gift,
        outcome: filters.field.outcome,
        consent: filters.field.consent,
        lastContact: filters.field.lastContact,
        promise: filters.field.promise,
        stage: filters.field.stage,
        tags: filters.field.tags,
        visitDate: filters.field.visitDate,
      },
      gift: filters.gift,
      outcome: filters.outcome,
      consent: filters.consent,
      lastContact: filters.lastContact,
      promise: filters.promise,
      stage: filters.stage,
      value: filters.value,
      visitDate: filters.visitDate,
    },
    segments: {
      title: copy.segments.title,
      // The six deck chips plus the Home-only promise-today segment.
      seeded: {
        expiring12: copy.segments.seeded.expiring12,
        notContacted24: copy.segments.seeded.notContacted24,
        returnedNotBought: copy.segments.seeded.returnedNotBought,
        consentedWhatsapp: copy.segments.seeded.consentedWhatsapp,
        bought: copy.segments.seeded.bought,
        new: copy.segments.seeded.new,
        promisesToday: copy.today.counter.promises,
      },
      save: copy.segments.save,
      saveName: copy.segments.saveName,
      saved: copy.segments.saved,
      personal: copy.segments.personal,
      shared: copy.segments.shared,
      share: copy.segments.share,
      rename: copy.segments.rename,
      delete: copy.segments.delete,
      deleteConfirm: copy.segments.deleteConfirm,
      seededLocked: copy.segments.seededLocked,
      max: copy.segments.max,
      empty: copy.segments.empty,
      error: copy.segments.error,
      shareOwnerOnly: copy.segments.shareOwnerOnly,
    },
    bulk: {
      selected: copy.bulk.selected,
      selectAll: copy.bulk.selectAll,
      selectAllWarn: copy.bulk.selectAllWarn,
      message: copy.bulk.message,
      tag: copy.bulk.tag,
      export: copy.bulk.export,
      delete: copy.bulk.delete,
      clearSelection: copy.bulk.clearSelection,
      empty: copy.bulk.empty,
      deleteTitle: copy.bulk.deleteTitle,
      deleteHint: copy.bulk.deleteHint,
      deleteConfirm: copy.bulk.deleteConfirm,
      exportTitle: copy.bulk.exportTitle,
      exportHint: copy.bulk.exportHint,
      tagTitle: copy.bulk.tagTitle,
      tagPick: copy.bulk.tagPick,
      tagAdd: copy.bulk.tagAdd,
      tagRemove: copy.bulk.tagRemove,
      undo: copy.bulk.undo,
      undoHint: copy.bulk.undoHint,
      denied: copy.bulk.denied,
      error: copy.bulk.error,
    },
    tags: {
      title: copy.tags.title,
      add: copy.tags.add,
      placeholder: copy.tags.placeholder,
      empty: copy.tags.empty,
      remove: copy.tags.remove,
      duplicate: copy.tags.duplicate,
      tooLong: copy.tags.tooLong,
      error: copy.tags.error,
    },
    person: {
      title: copy.person.title,
      lastOutcome: copy.person.lastOutcome,
      noOutcome: copy.person.noOutcome,
      lastContact: copy.person.lastContact,
      neverContacted: copy.person.neverContacted,
      passLink: copy.person.passLink,
      consentTransactional: copy.person.consentTransactional,
      consentMarketing: copy.person.consentMarketing,
      consentNone: copy.person.consentNone,
      testBadge: copy.person.testBadge,
    },
    sheet: {
      gift: filters.field.gift,
      giftRemaining: copy.sheet.giftRemaining,
      giftExpired: copy.sheet.giftExpired,
      giftUsed: copy.sheet.giftUsed,
      promise: copy.sheet.promise,
      close: copy.sheet.close,
    },
    audience: {
      title: messages.audience.title,
      selected: messages.audience.selected,
      sendable: messages.audience.sendable,
      excluded: messages.audience.excluded,
      zero: messages.audience.zero,
      zeroCta: messages.audience.zeroCta,
      manualHint: messages.channel.manualHint,
      frequency: messages.timing.frequency,
      reviewTitle: messages.review.title,
      // The People bulk «رسالة» handoff ends in the composer («ابدا رسالة»);
      // nothing in People ever sends (D3: audiences preview, then compose).
      compose: messages.home.start,
      exclusionTitle: messages.audience.exclusionTitle,
      exclusionHint: messages.audience.exclusionHint,
      exclusion: {
        noConsent: messages.exclusion.noConsent,
        optedOut: messages.exclusion.optedOut,
        noChannel: messages.exclusion.noChannel,
        alreadyTargeted: messages.exclusion.alreadyTargeted,
        frequency: messages.exclusion.frequency,
      },
    },
    export: {
      done: copy.settings.data.exportDone,
      empty: copy.settings.data.exportEmpty,
      error: copy.settings.data.exportError,
    },
    errors: {
      generic: copy.error.action,
      forbidden: copy.error.role,
      stale: copy.error.stale,
    },
  };
}
