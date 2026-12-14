import type {
  FilterGroup,
  SavedSegmentView,
  SegmentKey,
  SegmentRow,
} from "@/lib/db/queries/segments";

/**
 * Serialisable contracts between the server People page and its client islands.
 * Only `type` imports touch the server-only data layer, so a client island can
 * use these shapes without pulling SQL into the browser bundle.
 */
export type PeopleRow = SegmentRow;

export type PeopleTag = { id: string; name: string; color: string | null; usage: number };

/** A saved-segment chip always carries its server-encoded People href. */
export type PeopleSegmentChip = SavedSegmentView & { href: string };

export type PeopleSegments = {
  seeded: SavedSegmentView[];
  personal: PeopleSegmentChip[];
  shared: PeopleSegmentChip[];
};

export type PeopleFilterBase = {
  /** Exactly one of these is set: the current `?segment=` or `?f=` value. */
  segment: string | null;
  encodedFilter: string | null;
  search: string;
};

/**
 * Server-computed Messages handoff (D2 §4): the composer URL for the current
 * filter (select-all) and the composer's recipient cap for an explicit
 * selection. The island appends the ids itself through `buildComposerHref`.
 */
export type PeopleMessageHandoff = {
  messageHref: string;
  batchCap: number;
};

export type PeopleLabels = {
  title: string;
  search: string;
  searchPlaceholder: string;
  clear: string;
  loadMore: string;
  loadError: string;
  loading: string;
  empty: string;
  filteredEmpty: string;
  filteredEmptyCta: string;
  selectHint: string;
  testBadge: string;
  /** «للقراءة فقط.» cue shown when the role has no filter/bulk capability. */
  readOnlyCue: string;
  chips: {
    all: string;
    contact: string;
    expiring: string;
    bought: string;
    returned: string;
    consent: string;
    addFilter: string;
  };
  filters: {
    title: string;
    apply: string;
    applyCount: string;
    clearAll: string;
    remove: string;
    matchAll: string;
    matchAny: string;
    maxRules: string;
    addRule: string;
    empty: string;
    field: {
      gift: string;
      outcome: string;
      consent: string;
      lastContact: string;
      promise: string;
      stage: string;
      tags: string;
      visitDate: string;
    };
    gift: {
      remaining: string;
      expiring: string;
      expired: string;
      used: string;
      none: string;
    };
    outcome: { returned: string; bought: string; lost: string; none: string };
    consent: { transactional: string; marketing: string; none: string };
    lastContact: { never: string; lessThan: string; moreThan: string };
    promise: { today: string; upcoming: string; none: string };
    stage: { visitor: string; buyer: string };
    value: { remove: string; any: string; yes: string; no: string };
    visitDate: { within: string; before: string };
  };
  segments: {
    title: string;
    seeded: Record<SegmentKey, string>;
    save: string;
    saveName: string;
    saved: string;
    personal: string;
    shared: string;
    share: string;
    rename: string;
    delete: string;
    deleteConfirm: string;
    seededLocked: string;
    max: string;
    empty: string;
    error: string;
    shareOwnerOnly: string;
  };
  bulk: {
    selected: string;
    selectAll: string;
    selectAllWarn: string;
    message: string;
    tag: string;
    export: string;
    delete: string;
    clearSelection: string;
    empty: string;
    deleteTitle: string;
    deleteHint: string;
    deleteConfirm: string;
    exportTitle: string;
    exportHint: string;
    tagTitle: string;
    tagPick: string;
    tagAdd: string;
    tagRemove: string;
    undo: string;
    undoHint: string;
    denied: string;
    error: string;
  };
  tags: {
    title: string;
    add: string;
    placeholder: string;
    empty: string;
    remove: string;
    duplicate: string;
    tooLong: string;
    error: string;
  };
  person: {
    title: string;
    lastOutcome: string;
    noOutcome: string;
    lastContact: string;
    neverContacted: string;
    passLink: string;
    consentTransactional: string;
    consentMarketing: string;
    consentNone: string;
    testBadge: string;
  };
  sheet: {
    gift: string;
    giftRemaining: string;
    giftExpired: string;
    giftUsed: string;
    promise: string;
    close: string;
  };
  audience: {
    title: string;
    selected: string;
    sendable: string;
    excluded: string;
    zero: string;
    zeroCta: string;
    manualHint: string;
    frequency: string;
    reviewTitle: string;
    /** Primary People → Messages action; the composer is where anything is sent. */
    compose: string;
    exclusionTitle: string;
    exclusionHint: string;
    exclusion: {
      noConsent: string;
      optedOut: string;
      noChannel: string;
      alreadyTargeted: string;
      frequency: string;
    };
  };
  export: { done: string; empty: string; error: string };
  errors: { generic: string; forbidden: string; stale: string };
};

export type PeopleSelection =
  { kind: "ids"; ids: string[] } | { kind: "filter"; filter: FilterGroup };
