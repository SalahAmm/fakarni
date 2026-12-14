# v2.1 D2 â€” owner control console (Ø§Ù„Ù…Ø­Ù„ â€” Ù…Ø§ÙŠ Ù„Ø§ÙŠÙ)

- Status: implementation contract for E1/E5/E7 + D3 integration Â· Branch `feat/v2-1-production` Â· Date 2026-12-14.
- Inputs: ADRs 0006/0008/0009/0010/0011, the D2 discovery brief, `06-staff-auth.md`, `07-filters-segments.md`, current owner code (`components/owner/*`, `app/[locale]/admin/**`, `lib/i18n/v2/owner.ts`).
- One sentence: a shop brother with five minutes between customers sees one next action, acts in â‰¤2 taps, answers â€œwho?â€ in two taps, and never meets a technical word.

## 0. Decisions locked

1. The shop is a separate bare-route app at `/shop` (ADR 0008): own root layout, `/shop.webmanifest`, `/shop/sw.js`, `fakarni_shop` cookie, staff-language document. No locale segment in any shop URL; old `/admin` and `/{locale}/admin/*` 307 to the matching `/shop/*`.
2. Navigation is exactly **4 tabs + one centre Scan FAB**: Home Â· People Â· [Scan] Â· Messages Â· More. Scan is an action, never a tab. Insights, Settings, Team, Poster, New live in More.
3. Roles are owner/manager/counter, server-authoritative via `requireStaff(role)` (ADR 0010, `06-staff-auth.md`). The UI hides forbidden actions; the server refuses and the UI says Â«Ù…Ø§Ø´ÙŠ Ø¹Ù†Ø¯Ùƒ ØµÙ„Ø§Ø­ÙŠØ©Â»ØŒ never a stack trace.
4. All shop copy lives in `lib/i18n/v2/shop.ts`, shape-identical AR/FR, gated by `tests/copy.test.ts`. No hard-coded label in a component; owner language is a staff preference (AR default, FR optional) that only changes the shop document.
5. The 48-hour loop, the reminder engine and the Queueâ€™s manual WhatsApp remain the proven path. Bulk/campaigns never replace it (ADR 0009); manual is the default channel.
6. Client islands stay: scanner, handoff bar, filter/bulk bar, composer, settings/team/login forms, toggles. Everything else is a Server Component reading a server-side read model.

## 1. Information architecture

| Route | Screen | Tab/FAB | Counter | Manager | Owner |
|---|---|---|---|---|---|
| `/shop` | Home (login/setup/onboarding redirects first) | Home | yes | yes | yes |
| `/shop/people` | People list + filters; `?person=<id>` opens sheet | People | yes | yes | yes |
| `/shop/scan` | Scan modal; `?scan=1` on any tab renders it over that tab | FAB | yes | yes | yes |
| `/shop/messages` | Messages: playbooks, queue task count, campaigns | Messages | no | yes | yes |
| `/shop/more` | More menu (secondary entries + lock + language) | More | yes | yes | yes |
| `/shop/insights` | Return rate, coverage, queue SLA, campaign results | More | no | yes | yes |
| `/shop/settings` + `/[section]` | Shop, Gift & claim, Messages, Security, Data, About | More | no | no | yes |
| `/shop/team`, `/shop/team/invite` | Staff list, invite, reset, deactivate, devices | More | no | no | yes |
| `/shop/new`, `/shop/poster` | Add visitor, print poster | More | no | yes | yes |
| `/shop/login`, `/shop/setup`, `/shop/join`, `/shop/onboarding` | Gates and first run | â€” | â€” | â€” | â€” |

- Tabs own their screen; pushed screens (settings, team, onboarding, poster, new, messages/new, messages/[id], history, templates, manual) hide the tab bar and reserve 24px + safe-area; the person sheet is an overlay over its tab. Back returns to the originating tab, never to a redirect chain.
- URLs are the state: filters, segment and page live in `?f=`/`?segment=`/`?page=`; a copied shop URL never contains a name or phone (ADR 0009/`07`), only a short search string.
- The counterâ€™s only â€œaddâ€ path is Scan â†’ not found â†’ Â«Ø²ÙŠØ¯ Ø²Ø§Ø¦Ø±Â» so the counter never needs the New screen; manager+ gets New in More.
- 307 map: `/admin|/{locale}/admin/*` â†’ `/shop/*`, `/setup?key` â†’ `/shop/setup?key` while unconfigured, `/start` stays customer-only.

## 2. Shop shell contract

- `ShopShell`: 52px header (shop name Â«Ø§Ù„Ù…Ø­Ù„ â€” Ù…Ø§ÙŠ Ù„Ø§ÙŠÙÂ», role chip, staff avatar button opening lock/switch, language toggle) + scrolling content + `ShopTabBar` + optional `BulkBar`/`HandoffBar`/`UndoToast` in one fixed lane above the tab bar + safe-area padding. Max content width 440px phone, 768px tablet two-pane (list + person detail); no desktop dashboard.
- `ShopTabBar`: four 64px items + a 56px raised `ScanFab` in the visual centre; `aria-current`, focus ring, labels AR â‰¤9 chars (FR: Accueil/Clients/Messages/Plus); icon-only when viewport <360px or text scale â‰¥150%.
- Motion only on sheet open, toast and FAB press; no page transitions; prefetch the other tabs; `aria-live` route announcement. INP â‰¤200ms budget applies to every shop screen.

## 3. Home â€” one next action

- `getShopHome(staff)` read model returns: `next`, `counts`, `arrivals`, `health`, `onboarding`, `rate`. Priority is deterministic and documented: promise â‰¤60 min > gift expiry â‰¤6 h > never contacted >24 h > buyer follow-up > everything else; ties broken by deadline.
- `HomeNextAction` sentence contract: `{name}: {reason} â€” {verb}`.
- Reasons are exact copy keys: Â«Ø¹Ù†Ø¯Ùˆ Ù…ÙˆØ¹Ø¯ Ø§Ù„ÙŠÙˆÙ… {time}Â» / Â«Ø§Ù„Ù‡Ø¯ÙŠØ© ØªÙ†ØªÙ‡ÙŠ Ø¨Ø¹Ø¯ {hours}Â» / Â«Ù…Ø§ ØªÙˆØ§ØµÙ„Ù†Ø§Ø´ Ù…Ø¹Ø§Ù‡Â» / Â«Ø´Ø±Ø§ Ù‚Ø¨Ù„ â€” ØªØ§Ø¨Ø¹ÙˆÂ». Verbs: Â«ØªÙˆØ§ØµÙ„ Ù…Ø¹Ø§Ù‡ ÙˆØ§ØªØ³Ø§Ø¨Â» for a WhatsApp task, Â«Ø³Ø¬Ù‘Ù„ Ù†ØªÙŠØ¬Ø©Â» when the gift is at the counter. Never a bare number or an internal segment name.
- Card anatomy: name (80-char line clamp, full name in a11y label), local phone as one `bidi` tap-to-call, reason sentence, one primary button (WhatsApp handoff or record), secondary Â«Ø§Ù„ØªØ§Ù„ÙŠÂ» (snooze this person 2 h). Â«Ù…Ø§Ø´ÙŠ Ù‡ÙˆØŸÂ» is not needed in v1: skip = snooze.
- After confirm: optimistic remove + 300ms skeleton; next card slides in; `UndoToast` 30 s restores the outcome and the card. No full-page reload, no camera re-permission.
- Counters: three tappable tiles Â«ØªÙ†ØªÙ‡ÙŠ Ù‚Ø±ÙŠØ¨Ø§Ù‹Â» / Â«Ø®Ø§ØµÙƒ ØªØªÙˆØ§ØµÙ„Â» / Â«ÙˆØ¹ÙˆØ¯ Ø§Ù„ÙŠÙˆÙ…Â», each `<Link>` to `/shop/people?segment=â€¦` (this fixes the v2 dead stat strip). All zero â†’ one calm state Â«ÙƒÙ„Ø´ Ù…ØªØ§Ø¨Ø¹ âœ“Â» + Â«Ø§Ù…Ø³Ø­ Ø¨Ø·Ø§Ù‚Ø©Â».
- `HealthLine` (owner/manager only): Â«Ø¢Ø®Ø± ØªØ°ÙƒÙŠØ±Ø§Øª: Ù†Ø§Ø¬Ø­Ø© 12:40 Â· Ù…Ø¹Ù„Ù‘Ù‚Ø© 0 Â· ÙˆØ§ØªØ³Ø§Ø¨ ØªÙ„Ù‚Ø§Ø¦ÙŠ: Ù…Ø§Ø´ÙŠ Ù…ÙØ¹Ù‘Ù„Â» + link to More â†’ health. No cron/webhook/API words.
- Below: onboarding banner (if incomplete), arrivals today (last 6), one return-rate line (only at nâ‰¥10, no arrows/colours).
- Empty states: no visitors today â†’ primary Â«Ø§Ù…Ø³Ø­ Ø¨Ø·Ø§Ù‚Ø©Â», secondary Â«Ø´ÙˆÙ Ø§Ù„Ø¨ÙˆØ³ØªØ±Â»; no tasks but visitors exist â†’ Â«ÙƒÙ„Ø´ Ù…ØªØ§Ø¨Ø¹Â» + link to People.

## 4. People â€” filters, saved segments, bulk

- `PeopleFilterBar`: search (Arabic folding, last-9 phone, 300 ms debounce, clear button), six quick chips (Ø§Ù„ÙƒÙ„ØŒ Ø®Ø§ØµÙƒ ØªØªÙˆØ§ØµÙ„ØŒ Ø¨Ø§Ù‚ÙŠ <12hØŒ Ø´Ø±Ø§ÙˆØŒ Ø±Ø¬Ø¹ÙˆØŒ ÙˆØ§ÙÙ‚Ùˆ ÙˆØ§ØªØ³Ø§Ø¨), Â«+ ÙÙ„ØªØ±Â» and the live count Â«N Ø²Ø§Ø¦Ø±Â». Quick chips are segments, not a second filter language.
- `FilterSheet`: sentence-builder rows, no field/operator jargon â€” Â«Ø§Ù„Ù‡Ø¯ÙŠØ©Â» (Ø¨Ø§Ù‚ÙŠ/Ø§Ù†ØªÙ‡Ù‰/Ø§Ø³ØªØ¹Ù…Ù„/Ø¨Ù„Ø§ Ù‡Ø¯ÙŠØ©), Â«Ø§Ù„Ù†ØªÙŠØ¬Ø©Â» (Ø±Ø¬Ø¹/Ø´Ø±Ø§/Ù…Ø§ Ø±Ø¬Ø¹Ø´/Ø¨Ù„Ø§ Ù†ØªÙŠØ¬Ø©), Â«Ø§Ù„Ù…ÙˆØ§ÙÙ‚Ø©Â» (ØªØ°ÙƒÙŠØ± ÙˆØ§ØªØ³Ø§Ø¨/Ø±Ø³Ø§Ø¦Ù„ ØªØ³ÙˆÙŠÙ‚ÙŠØ©/Ø¨Ù„Ø§), Â«Ø¢Ø®Ø± ØªÙˆØ§ØµÙ„Â» (Ø£Ù‚Ù„ Ù…Ù† N Ø³Ø§Ø¹Ø©/Ø£ÙƒØ«Ø± Ù…Ù† N ÙŠÙˆÙ…), Â«Ø§Ù„ÙˆØ³ÙˆÙ…Â», Â«ØªØ§Ø±ÙŠØ® Ø§Ù„Ø²ÙŠØ§Ø±Ø©Â».
- Apply shows the exact count before it commits and Â«Ø§Ù…Ø³Ø­ Ø§Ù„ÙƒÙ„Â» restores the default view; rules are capped at 10/3 groups, validated server-side (`07-filters-segments.md`).
- Saved segments: six seeded shared segments from `07-filters-segments.md`, plus personal saves (name AR/FR, shared toggle owner-only, max 20, own delete/rename; seeded never deletable). Chips show live counts and feed both bulk actions and Message audiences.
- List rows are one 64px control (name, state sentence, tag chips, last-outcome badge, small Â«ÙˆØ§ØªØ³Ø§Ø¨ âœ“Â» only for marketing consent) and open `PersonSheet`; long-press enters selection (manager/owner only). Deleted and test customers are excluded by default and never counted.
- `PersonSheet`: identity, gift window, last contact, notes, tags, outcome history, pass link; actions by role â€” ÙˆØ§ØªØ³Ø§Ø¨ (manual handoff), Ø³Ø¬Ù‘Ù„ Ù†ØªÙŠØ¬Ø©, Ø²ÙŠØ¯ Ù…Ù„Ø§Ø­Ø¸Ø©, Ø¨Ø¯Ù‘Ù„ Ø§Ù„ÙˆØ³ÙˆÙ…, Ø§ÙØªØ­ Ø§Ù„Ø¨Ø·Ø§Ù‚Ø©; owner-only delete (soft, confirm, 30 s undo). No bulk outcome changes in v1.
- `BulkBar` (64px, above tab bar, replaces `UndoToast` lane position): Â«N Ù…Ø­Ø¯Ø¯Â» + primary Â«Ø±Ø³Ø§Ù„Ø©Â» + overflow ÙˆØ³Ù… / ØªØµØ¯ÙŠØ± / Ø­ÙŠÙ‘Ø¯; selection is an AST with count, not a list of ids; Â«Ø­Ø¯Ø¯ Ø§Ù„ÙƒÙ„ ÙÙŠ Ù‡Ø§Ø¯ Ø§Ù„ÙÙ„ØªØ±Â» warns above 500; manual WhatsApp send â‰¤20; counter has no selection mode at all.
- Empty and filtered-empty states name the active filter and offer one Â«Ø§Ù…Ø³Ø­ Ø§Ù„ÙÙ„ØªØ±Â» link; 0 results never shows a blank screen.
- Performance: server-side count and list only, p95 count <500 ms at 10k customers (`07`), cursor pagination 50/page, no client filtering.

## 5. Scan modal

- Entry: centre FAB from any tab (`?scan=1` keeps the tab underneath), Home empty state, Person search fallback. Deep link `/shop/scan` renders full-screen for old links. Close returns to the originating tab.
- First use only: permission primer (Â«Ø¨Ø§Ø´ Ù†Ù‚Ø±Ø§Ùˆ Ø§Ù„Ø¨Ø·Ø§Ù‚Ø©ØŒ Ù†Ø­ØªØ§Ø¬Ùˆ Ø§Ù„ÙƒØ§Ù…ÙŠØ±Ø§Â» + Â«Ø³Ù…Ø­Â» / Â«Ù…Ø§Ø´ÙŠ Ø¯Ø±ÙƒÂ»), then the browser prompt; after that the camera arms automatically on open.
- Layout at 320px: camera stage 40â€“45vh (min 180px), torch button, duplicate-scan card, then the manual phone search always above the fold. Camera denied â†’ Â«Ù…Ø§ Ù‚Ø¯Ø±Ù†Ø§Ø´ Ù†ÙØªØ­Ùˆ Ø§Ù„ÙƒØ§Ù…ÙŠØ±Ø§Â» + Â«Ø§ÙØªØ­ Ø§Ù„Ø¥Ø¹Ø¯Ø§Ø¯Ø§ØªÂ» + manual search, never a dead black box.
- Detection: debounce 300 ms; duplicate within 10 min â†’ Â«Ù‡Ø°ÙŠ Ø§Ù„Ø¨Ø·Ø§Ù‚Ø© ØªØ³Ø¬Ù„Øª Ø¯Ø±Ùƒ Ø¹Ù†Ø¯ {staff}Â»; not found â†’ Â«Ù…Ø§ Ù„Ù‚ÙŠÙ†Ø§Ø´ Ù‡Ø§Ø¯ Ø§Ù„Ø¨Ø·Ø§Ù‚Ø©Â» + Â«Ø²ÙŠØ¯ Ø²Ø§Ø¦Ø±Â» (counter allowed here) + Â«Ø¹Ø§ÙˆØ¯Â».
- Found: `PersonSheet`-style card with Â«ÙˆØ§Ø´ ØµØ§Ø±ØŸÂ» 2Ã—2 `OutcomeGrid`: Ø®Ø°Ø§ Ø§Ù„Ù‡Ø¯ÙŠØ© (only when the gift is active), Ø±Ø¬Ø¹, Ø´Ø±Ø§, Ù…Ø§ Ø±Ø¬Ø¹Ø´ (only after expiry). One record â†’ success beat (haptic + Â«ØªØ³Ø¬Ù‘Ù„Â») + 30 s undo; camera re-arms for the next customer without a tap. No navigation, no page reload.
- Optional kiosk touches: keep-awake while the camera is active, stop the stream on background, audible tick for no-screen staff. Scanâ†’outcome median â‰¤10 s, p90 â‰¤20 s (README gate).

## 6. Messages tab (UX owned by D3)

- Home of Messages: three playbook cards (ØªØ°ÙƒÙŠØ± 12 Ø³Ø§Ø¹Ø©, ÙˆØ§ØªØ³Ø§Ø¨ 6 Ø³Ø§Ø¹Ø§Øª, Ø¹Ù†Ø§ÙŠØ© Ø¨Ø¹Ø¯ Ø§Ù„Ø´Ø±Ø§Ø¡) with on/pause, next run, last result; Â«N Ø±Ø³Ø§Ù„Ø© ØªÙ†ØªØ¸Ø±Â» queue shortcut; campaigns list with honest status; Templates link.
- Manual one-at-a-time keeps the `HandoffBar`; D2 owns that bar, D3 owns composer/statuses. Cloud off is always stated plainly: Â«Ø§Ù„ÙˆØ§ØªØ³Ø§Ø¨ Ø§Ù„ØªÙ„Ù‚Ø§Ø¦ÙŠ Ù…Ø§Ø´ÙŠ Ù…ÙØ¹Ù‘Ù„Â» + Â«Ø´ÙˆÙ Ø§Ù„Ø´Ø±Ø·Â» â€” never implied.
- Counter never sees this tab; manager/owner can prepare, test-to-self and hold-to-send. All sends pass the role guard, consent/exclusion re-check, cap, quiet hours and kill switch (ADR 0009); the UI never promises delivery before a provider confirmation.
- Composer entry from People bulk or Messages â†’ same screen; on finish it returns to Messages with a live status card. Manual batch â‰¤20 and labelled Â«ÙˆØ§Ø­Ø¯ ÙˆØ§Ø­Ø¯Â»ØŒ never Â«Ø¥Ø±Ø³Ø§Ù„ Ø¬Ù…Ø§Ø¹ÙŠÂ».

## 7. More, Insights, Settings

- More is a role-filtered list of rows with one-line explanations: Insights (owner/manager), Settings (owner), Team (owner), Poster (manager+), New visitor (manager+), Export CSV (owner), Health & support (owner/manager), Language (all), Â«Ù‚ÙÙ„ Ù„Ù„Ø¹Ù…ÙŠÙ„Â» (all), Lock now (all), Install/version (all). Each row is one 56px control; no nested menus.
- Insights: 48 h return rate (nâ‰¥10), contact coverage last 24 h, queue SLA, gift usage, campaign outcomes; at most three small charts, no revenue claims; every number links to the filter that produced it. Counter hidden.
- Settings subpages, each own form + Server Action + `settings_version` optimistic check.
  - **Shop** (name AR/FR, address, phone, WhatsApp, map) Â· **Gift & claim** (gift name/offer/terms with AR/FR tabs, live claim preview, public-copy change confirmation).
  - **Messages** (template status, quiet hours 21:00â€“09:00 read-only explanation, caps owner-only, Cloud status) Â· **Security** (change own PIN, auto-lock info, recovery-code print, sessions/devices) Â· **Data** (export CSV, privacy, delete goes through People) Â· **About** (version, health line, support WhatsApp).
- Settings rules: only visible fields are submitted (no hidden cross-group inputs â†’ no lost updates), dirty guard uses the existing Â«Ø¹Ù†Ø¯Ùƒ ØªØ¨Ø¯ÙŠÙ„ Ù…Ø§ ØªØ­ÙØ¸Ø´Â» copy, save toast + 30 s Â«Ø±Ø¬Ù‘Ø¹Â» for gift copy, no developer residue (raw URLs, version `0.1.0`, Â«www.google.comÂ»).
- No charts or export on tablet-only; everything reachable in â‰¤2 taps from More.

## 8. Onboarding â€” six steps

1. Ø§Ø·Ø¨Ø¹ Ø§Ù„Ø¨ÙˆØ³ØªØ± â€” More/Home primary, completion = poster route printed once.
2. Ø¬Ø±Ù‘Ø¨ Ø¨Ø·Ø§Ù‚Ø© â€” shop creates one seeded `is_test` demo pass and opens `/card/[token]` in a new tab (QR visible); completion = demo pass opened.
3. Ø§Ù…Ø³Ø­Ù‡Ø§ ÙˆØ³Ø¬Ù‘Ù„ Ù†ØªÙŠØ¬Ø© â€” completion = one outcome by this staff on the demo customer.
4. Ø¬Ø±Ù‘Ø¨ ÙˆØ§ØªØ³Ø§Ø¨ â€” one manual handoff opened + confirmed on the demo customer (or skipped once).
5. Ø²ÙŠØ¯ ØµØ§Ø­Ø¨Ùƒ â€” invite created (skippable; step 6 does not depend on it).
6. Ø§Ù‚ÙÙ„ Ù„Ù„Ø¹Ù…ÙŠÙ„ ÙˆØ§ÙØªØ­ â€” lock event + successful unlock.
- Each step card: title, one-line why, deep link, auto check âœ“, Â«Ø¯ÙˆØ²Â» skip; progress Â«2/6Â» on Home; resumable server-side from real rows (no local-only progress); completion timestamp stored once. Steps 1â€“3 are the minimum Â«Ø¬Ø§Ù‡Ø²Â» set; the Home banner is one row, dismissible, and never blocks the loop.
- First login after setup lands on onboarding once; subsequent logins go Home. Setup (`/shop/setup?key=`) creates the founding owner, PIN and the printed recovery code â€” no second setup.

## 9. Team and roles

- `/shop/team` (owner): staff rows with name, role, live state, last active, device count; invite sheet with role cards and capability bullets; 24 h single-use code shared by WhatsApp link; `/shop/join?code=` sets name + own PIN; owner can change role, reset a staff PIN, deactivate (revokes devices), and print the recovery code.
- Role surface, exactly as `06-staff-auth.md`: counter = Home, Scan, People view, outcomes, manual WhatsApp, add via scan; manager = + filters/segments/bulk, Messages, Poster, New, Insights; owner = + Settings, Team, export, delete, Cloud/spend/kill switch. Every mutation writes `audit_log.actor_staff_id`; outcomes store `staff_id`.
- Counterâ€™s More hides Messages/Settings/Team/Insights/Export and shows a neutral Â«Ù…Ø§Ø´ÙŠ Ø¹Ù†Ø¯Ùƒ ØµÙ„Ø§Ø­ÙŠØ©Â» if a URL is typed. Role changes mid-session force a reload; deactivated staff fail the guard.
- No name, phone or campaign content on a locked-screen push (ADR 0010); all staff push deep-links open `/shop` and ask for the PIN.

## 10. Lock, handoff and device behavior

- Auto-lock: 5 min hidden / 15 min idle (unchanged), plus one-tap Â«Ù‚ÙÙ„ Ù„Ù„Ø¹Ù…ÙŠÙ„Â» in the header and More that locks instantly without showing a PIN pad to the customer. Lock screen: shop name, last staff name + 6-cell PIN, Â«Ù…Ø§Ø´ÙŠ Ø£Ù†Ø§ØŸÂ» â†’ staff picker; 5 attempts/15 min per staff+IP; offline verification message; no OTP, no reset backdoor.
- Handoff suspension: when a WhatsApp task is `pending` (sessionStorage marker + `whatsapp_outbox` claim), the hidden timer is suspended until Â«Ø¥ÙŠÙ‡Â»/Â«Ù„Ø§Â» or 30 min.
- After 30 min the app locks; unlocking restores the pending confirmation if the 10-min lease still exists, otherwise the card offers Â«Ø¹Ø§ÙˆØ¯Â» (task was requeued) â€” the owner is never told a message was sent when it was not.
- `HandoffBar`: appears after `window.open` and on return-to-focus â€” Â«Ø¨Ø¹Ø«Øª Ø§Ù„Ø±Ø³Ø§Ù„Ø© Ù„Ù€ {name}ØŸÂ» Â«Ø¥ÙŠÙ‡Â» / Â«Ù„Ø§Â» / Â«Ù†Ø³Ø® Ø§Ù„Ø±Ø³Ø§Ù„Ø©Â». Popup blocked â†’ in-app sheet with the prefilled text, Â«Ù†Ø³Ø®Â» and Â«Ø§ÙØªØ­ ÙˆØ§ØªØ³Ø§Ø¨Â» retry instead of `location.assign` (todayâ€™s bug: leaving the app loses the confirmation).
- Two devices: claims are leased (10 min) so two staff cannot send the same task; the second sees Â«Ø¹Ù†Ø¯ {staff}Â» and can wait or skip; no duplicate send.
- Offline: reads show the cached last snapshot with a visible reason, writes disabled (Â«Ø¨Ù„Ø§ Ø´Ø¨ÙƒØ©. Ù…Ø§ ØªØ³Ø¬Ù„Ø´ Ø¯Ø±ÙƒÂ»), queue tasks stay pending; service worker never caches secrets or staff HTML across apps.

## 11. Undo, confirmation, defaults

- One undo lane, 30 s: outcome recorded, tag add/remove, customer soft-delete, gift-copy save. The latest action wins the lane; server enforces the window with a compensating write; after undo the row returns without a reload.
- Confirmation is reserved for five things: bulk/campaign send (hold-to-send 1.5 s + typed recipient count), delete customer, Cloud/spend-cap enable (owner), deactivate staff/reset PIN, public gift-copy change (shows the claim preview). Nothing routine confirms â€” scan, outcome, WhatsApp open, next, filter apply never ask twice.
- Defaults: manual channel; quiet hours 21:00â€“09:00, send window 09:00â€“19:00; manual batch â‰¤20; one marketing message/customer/14 days; People excludes deleted/test; language AR; Home priority order; scan manual search; Cloud off until four gates green; per-section settings save.
- Guardrails visible to the owner: current queue count, last successful reminder run, kill-switch state (owner), and Â«N Ø®Ø§Ø±Ø¬ Ø§Ù„Ø­Ø³Ø§Ø¨Â» exclusion counts before any bulk action.

## 12. Plain language and never-see

- Copy source `lib/i18n/v2/shop.ts`; no string in JSX; parity/length/banned-term tests; AR is Darja, FR is standard French; dates `Africa/Algiers`, phones local 05 with `bidi` isolation, no `dir="ltr"` blocks inside RTL sentences.
- Sentence rules: verb + why + window (Â«Ø®Ø§ØµÙƒ ØªØªÙˆØ§ØµÙ„ Ù…Ø¹Ø§Ù‡ â€” Ø§Ù„Ù‡Ø¯ÙŠØ© ØªÙ†ØªÙ‡ÙŠ Ø¨Ø¹Ø¯ 6 Ø³Ø§Ø¹Ø§ØªÂ»); never a negation-only stat (Â«Ù…Ø§ ØªÙˆØ§ØµÙ„Ù†Ø§Ø´Â» â†’ Â«6 Ø²ÙˆØ§Ø± Ø®Ø§ØµÙƒ ØªØªÙˆØ§ØµÙ„ Ù…Ø¹Ø§Ù‡Ù…Â»); never a bare count; never a system noun; time ranges always Â«Ù…Ù† 21:00 Ø­ØªÙ‰ 09:00Â» (fixes the reversed range bug).
- Term map (owner word â† system): Ø§Ù„Ø²ÙˆØ§Ø± â† customers, Ø§Ù„Ø±Ø³Ø§Ø¦Ù„ â† campaigns, Ø§Ù„ØªØ°ÙƒÙŠØ±Ø§Øª â† automations, Ø§Ù„Ù…ØªØ§Ø¨Ø¹Ø© â† queue tasks, Ø§Ù„ÙˆØ§ØªØ³Ø§Ø¨ Ø§Ù„ØªÙ„Ù‚Ø§Ø¦ÙŠ â† Cloud API, Ø§Ù„ØµØ­Ø© â† health check, Ø§Ù„ÙÙ„ØªØ±/Ø§Ù„Ø´Ø±ÙŠØ­Ø© â† segment.
- Never-see (owner/manager/counter): PIN/session hashes, JWT, env names, DB ids, JSON errors, provider tokens, cron/webhook/API/template-category/PITR words, other staff PINs, deleted or test rows, spend/cap internals (counter/manager), raw consent fields (state only), delivery guarantees.
- Never-see (owner): customer checkout or claim screens inside `/shop`; the customer app never links to `/shop` except the privacy Â«Ø¯Ø®ÙˆÙ„ Ø§Ù„Ù…ØªØ¬Ø±Â». Counter never sees Messages/Settings/Team/Insights/export.

## 13. Component contracts

| Component | Contract |
|---|---|
| `ShopShell` | Header + content + fixed lane + `ShopTabBar`; server component; role from `getStaff()`; one render for every shop route. |
| `ShopTabBar` + `ScanFab` | 4 links + centre button; active from pathname; FAB opens `?scan=1`; icon-only at <360px/â‰¥150% text; 64px targets. |
| `HomeNextAction` | `{next, onSnooze, onConfirm}`; reason sentence client-safe copy; optimistic advance; skeleton; never renders a raw outcome kind. |
| `HomeCounters` | `[{count, label, href}]`; `<Link>` each; 0 count still navigable; one aria-label per tile. |
| `HealthLine` | `{lastRunAt, pending, cloudState}`; role-gated; always qualitative + timestamp; no jargon. |
| `PeopleFilterBar` | `{query, chips, count, onChange}`; URL-synced; debounce 300 ms; clear per chip. |
| `FilterSheet` | `{ast, onApply}`; sentence builders; live count; apply disabled at 0 rules? no â€” Â«Ø§Ù„ÙƒÙ„Â»; max 10 rules/3 groups (`07`). |
| `SegmentChips` | `{segments, activeId}`; seeded + personal; live counts; save/rename/delete rules by role. |
| `BulkBar` | `{count, selectedAll, actions}`; 64px above lane; manager+chat; typed count on delete; no counter. |
| `PersonSheet` | `{person, role, onOutcome, onHandoff, onDelete}`; one sheet for list and scan; deep-linkable `?person=`. |
| `ScanModal` | `{open, onClose, onResult}`; primer state machine; camera lifecycle; manual fallback; duplicate/not-found states; re-arms after outcome. |
| `HandoffBar` | `{task, onConfirm, onDeny, onCopy}`; persists across focus; suspends auto-lock; timeout 30 min. |
| `UndoToast` | one lane, 30 s, `{message, undo()}`; replaces BulkBar slot; screen-reader `role="status"`. |
| `SettingsSectionForm` | one section = one action; `settingsVersion`; dirty guard; success toast + optional revert. |
| `RoleGate` | `{allow, role, children}`; UI only; every action still calls `requireStaff` (missing guard = P1). |
| `OnboardingCard` | `{step, total, actionHref, onSkip}`; derived from server truth; one row on Home; never modal-blocking. |
| `StaffLockScreen` | staff picker + 6-cell PIN; attempts/countdown; Â«Ù‚ÙÙ„ Ù„Ù„Ø¹Ù…ÙŠÙ„Â» variant without names; no reset link. |

## 14. Task metrics (first-party `events`, no third-party)

- Events: `shop.home.shown|acted|snoozed`, `shop.task.completed{kind,ms,taps}`, `shop.scan.opened|detected|outcome{ms}`, `shop.followup.opened|confirmed{ms}`, `shop.handoff.opened|returned|confirmed|abandoned`, `shop.people.filter_applied`, `shop.segment.saved|used`.
- More events: `shop.bulk.preview|started|aborted`, `shop.message.confirmed`, `shop.settings.saved|error`, `shop.lock.interrupted`, `shop.undo.used`, `shop.onboarding.step_done`, `shop.role.denied`; all carry role + staff id (never a customer name in logs).
- Targets: scanâ†’outcome p50 â‰¤10 s / p90 â‰¤20 s; follow-up openâ†’confirmed â‰¤25 s and â‰¤2 taps; Home first tap â‰¤5 s from open; settings save p90 â‰¤30 s, errors <1%; undo â‰¤2 per 100 outcomes; handoff abandonment <5%; lock interruptions â‰¤1 per shift; bulk aborted â‰¤2%; onboarding 6/6 â‰¥80% within 7 days; People count p95 <500 ms; INP â‰¤200 ms.
- Every metric keys by role and by staff, never by customer name in logs; role denials must be 0 unexpected after week 1; events are aggregated by cron into Insights and never sent to a third party (ADR 0011).
- Ship gate: these numbers are measured in production build via E2E/perf harness, not asserted in a doc.

## 15. Edge cases (320 / dark / FR / 200% text)

- 320Ã—568: tab labels â‰¤9 chars, FAB 56px; next-action sentence clamped to 2 lines with the full sentence in the accessible name; scan camera 180px min with manual search above the fold; `FilterSheet` full-height scroll with sticky apply; BulkBar and UndoToast share one lane (no stacking); 2Ã—2 outcome grid â‰¥56px per cell.
- 200% text / 400% zoom: no fixed-height text boxes; tab bar switches to icon-only; header title truncates with a full `aria-label`; filter/settings rows wrap instead of clipping; targets grow to 64px; test at browser zoom 200% and root font-size 200% â€” zero horizontal scroll, zero clipped labels, no hidden save button.
- Dark: tokens only (no hard-coded hex), camera overlay contrast â‰¥4.5:1, lock screen readable, QR stays white-on-white when printed; poster/print surface unaffected by theme.
- FR/LTR: shop document `dir`/`lang` follow staff preference; FR labels are short (Accueil/Clients/Messages/Plus); long words (Ã©chÃ©ance, rendez-vous) wrap; AR/FR parity test; dates `fr-DZ`, times `Africa/Algiers`, phones `05â€¦`; switching language never loses filter/selection state.
- Session/role: no session â†’ login; unconfigured â†’ setup; role changed or staff deactivated mid-session â†’ reload + neutral message; two tabs on one device share the session; browser back after logout lands on login, not stale data.
- Camera: denied, no camera, torch unavailable, QR too small/too close, non-card QR (Â«Ù‡Ø°Ø§ Ù…Ø§Ø´ÙŠ QR Ø¨Ø·Ø§Ù‚Ø©Â»), duplicate card, offline lookup; each has a manual phone path and one retry.
- Data: long names (80 chars), mixed Arabic/Latin names, foreign or mistyped phones, deleted customer opened in a tab, 0-result filters, customer with no voucher, gift used/expired between preview and action, marketing opt-out mid-batch, queue empty.
- Network: slow 3G shows skeletons, not empty states; failed action keeps input and shows Â«Ø¹Ø§ÙˆØ¯Â»; offline writes visibly disabled; a lost response after a successful send is reconciled by the idempotency key, never double-recorded.

