# v2.1 D2 — owner control console (المحل — ماي لايف)

- Status: implementation contract for E1/E5/E7 + D3 integration · Branch `feat/v2-1-production` · Date 2026-12-14.
- Inputs: ADRs 0006/0008/0009/0010/0011, the D2 discovery brief, `06-staff-auth.md`, `07-filters-segments.md`, current owner code (`components/owner/*`, `app/[locale]/admin/**`, `lib/i18n/v2/owner.ts`).
- One sentence: a shop brother with five minutes between customers sees one next action, acts in ≤2 taps, answers “who?” in two taps, and never meets a technical word.

## 0. Decisions locked

1. The shop is a separate bare-route app at `/shop` (ADR 0008): own root layout, `/shop.webmanifest`, `/shop/sw.js`, `fakarni_shop` cookie, staff-language document. No locale segment in any shop URL; old `/admin` and `/{locale}/admin/*` 307 to the matching `/shop/*`.
2. Navigation is exactly **4 tabs + one centre Scan FAB**: Home · People · [Scan] · Messages · More. Scan is an action, never a tab. Insights, Settings, Team, Poster, New live in More.
3. Roles are owner/manager/counter, server-authoritative via `requireStaff(role)` (ADR 0010, `06-staff-auth.md`). The UI hides forbidden actions; the server refuses and the UI says «ماشي عندك صلاحية»، never a stack trace.
4. All shop copy lives in `lib/i18n/v2/shop.ts`, shape-identical AR/FR, gated by `tests/copy.test.ts`. No hard-coded label in a component; owner language is a staff preference (AR default, FR optional) that only changes the shop document.
5. The 48-hour loop, the reminder engine and the Queue’s manual WhatsApp remain the proven path. Bulk/campaigns never replace it (ADR 0009); manual is the default channel.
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
| `/shop/login`, `/shop/setup`, `/shop/join`, `/shop/onboarding` | Gates and first run | — | — | — | — |

- Tabs own their screen; pushed screens (person sheet, settings section, team, poster, new) keep the tab bar visible except the scan modal and lock screen. Back returns to the originating tab, never to a redirect chain.
- URLs are the state: filters, segment and page live in `?f=`/`?segment=`/`?page=`; a copied shop URL never contains a name or phone (ADR 0009/`07`), only a short search string.
- The counter’s only “add” path is Scan → not found → «زيد زائر» so the counter never needs the New screen; manager+ gets New in More.
- 307 map: `/admin|/{locale}/admin/*` → `/shop/*`, `/setup?key` → `/shop/setup?key` while unconfigured, `/start` stays customer-only.

## 2. Shop shell contract

- `ShopShell`: 52px header (shop name «المحل — ماي لايف», role chip, staff avatar button opening lock/switch, language toggle) + scrolling content + `ShopTabBar` + optional `BulkBar`/`HandoffBar`/`UndoToast` in one fixed lane above the tab bar + safe-area padding. Max content width 440px phone, 768px tablet two-pane (list + person detail); no desktop dashboard.
- `ShopTabBar`: four 64px items + a 56px raised `ScanFab` in the visual centre; `aria-current`, focus ring, labels AR ≤9 chars (FR: Accueil/Clients/Messages/Plus); icon-only when viewport <360px or text scale ≥150%.
- Motion only on sheet open, toast and FAB press; no page transitions; prefetch the other tabs; `aria-live` route announcement. INP ≤200ms budget applies to every shop screen.

## 3. Home — one next action

- `getShopHome(staff)` read model returns: `next`, `counts`, `arrivals`, `health`, `onboarding`, `rate`. Priority is deterministic and documented: promise ≤60 min > gift expiry ≤6 h > never contacted >24 h > buyer follow-up > everything else; ties broken by deadline.
- `HomeNextAction` sentence contract: `{name}: {reason} — {verb}`.
- Reasons are exact copy keys: «عندو موعد اليوم {time}» / «الهدية تنتهي بعد {hours}» / «ما تواصلناش معاه» / «شرا قبل — تابعو». Verbs: «تواصل معاه واتساب» for a WhatsApp task, «سجّل نتيجة» when the gift is at the counter. Never a bare number or an internal segment name.
- Card anatomy: name (80-char line clamp, full name in a11y label), local phone as one `bidi` tap-to-call, reason sentence, one primary button (WhatsApp handoff or record), secondary «التالي» (snooze this person 2 h). «ماشي هو؟» is not needed in v1: skip = snooze.
- After confirm: optimistic remove + 300ms skeleton; next card slides in; `UndoToast` 30 s restores the outcome and the card. No full-page reload, no camera re-permission.
- Counters: three tappable tiles «تنتهي قريباً» / «خاصك تتواصل» / «وعود اليوم», each `<Link>` to `/shop/people?segment=…` (this fixes the v2 dead stat strip). All zero → one calm state «كلش متابع ✓» + «امسح بطاقة».
- `HealthLine` (owner/manager only): «آخر تذكيرات: ناجحة 12:40 · معلّقة 0 · واتساب تلقائي: ماشي مفعّل» + link to More → health. No cron/webhook/API words.
- Below: onboarding banner (if incomplete), arrivals today (last 6), one return-rate line (only at n≥10, no arrows/colours).
- Empty states: no visitors today → primary «امسح بطاقة», secondary «شوف البوستر»; no tasks but visitors exist → «كلش متابع» + link to People.

## 4. People — filters, saved segments, bulk

- `PeopleFilterBar`: search (Arabic folding, last-9 phone, 300 ms debounce, clear button), six quick chips (الكل، خاصك تتواصل، باقي <12h، شراو، رجعو، وافقو واتساب), «+ فلتر» and the live count «N زائر». Quick chips are segments, not a second filter language.
- `FilterSheet`: sentence-builder rows, no field/operator jargon — «الهدية» (باقي/انتهى/استعمل/بلا هدية), «النتيجة» (رجع/شرا/ما رجعش/بلا نتيجة), «الموافقة» (تذكير واتساب/رسائل تسويقية/بلا), «آخر تواصل» (أقل من N ساعة/أكثر من N يوم), «الوسوم», «تاريخ الزيارة».
- Apply shows the exact count before it commits and «امسح الكل» restores the default view; rules are capped at 10/3 groups, validated server-side (`07-filters-segments.md`).
- Saved segments: six seeded shared segments from `07-filters-segments.md`, plus personal saves (name AR/FR, shared toggle owner-only, max 20, own delete/rename; seeded never deletable). Chips show live counts and feed both bulk actions and Message audiences.
- List rows are one 64px control (name, state sentence, tag chips, last-outcome badge, small «واتساب ✓» only for marketing consent) and open `PersonSheet`; long-press enters selection (manager/owner only). Deleted and test customers are excluded by default and never counted.
- `PersonSheet`: identity, gift window, last contact, notes, tags, outcome history, pass link; actions by role — واتساب (manual handoff), سجّل نتيجة, زيد ملاحظة, بدّل الوسوم, افتح البطاقة; owner-only delete (soft, confirm, 30 s undo). No bulk outcome changes in v1.
- `BulkBar` (64px, above tab bar, replaces `UndoToast` lane position): «N محدد» + primary «رسالة» + overflow وسم / تصدير / حيّد; selection is an AST with count, not a list of ids; «حدد الكل في هاد الفلتر» warns above 500; manual WhatsApp send ≤20; counter has no selection mode at all.
- Empty and filtered-empty states name the active filter and offer one «امسح الفلتر» link; 0 results never shows a blank screen.
- Performance: server-side count and list only, p95 count <500 ms at 10k customers (`07`), cursor pagination 50/page, no client filtering.

## 5. Scan modal

- Entry: centre FAB from any tab (`?scan=1` keeps the tab underneath), Home empty state, Person search fallback. Deep link `/shop/scan` renders full-screen for old links. Close returns to the originating tab.
- First use only: permission primer («باش نقراو البطاقة، نحتاجو الكاميرا» + «سمح» / «ماشي درك»), then the browser prompt; after that the camera arms automatically on open.
- Layout at 320px: camera stage 40–45vh (min 180px), torch button, duplicate-scan card, then the manual phone search always above the fold. Camera denied → «ما قدرناش نفتحو الكاميرا» + «افتح الإعدادات» + manual search, never a dead black box.
- Detection: debounce 300 ms; duplicate within 10 min → «هذي البطاقة تسجلت درك عند {staff}»; not found → «ما لقيناش هاد البطاقة» + «زيد زائر» (counter allowed here) + «عاود».
- Found: `PersonSheet`-style card with «واش صار؟» 2×2 `OutcomeGrid`: خذا الهدية (only when the gift is active), رجع, شرا, ما رجعش (only after expiry). One record → success beat (haptic + «تسجّل») + 30 s undo; camera re-arms for the next customer without a tap. No navigation, no page reload.
- Optional kiosk touches: keep-awake while the camera is active, stop the stream on background, audible tick for no-screen staff. Scan→outcome median ≤10 s, p90 ≤20 s (README gate).

## 6. Messages tab (UX owned by D3)

- Home of Messages: three playbook cards (تذكير 12 ساعة, واتساب 6 ساعات, عناية بعد الشراء) with on/pause, next run, last result; «N رسالة تنتظر» queue shortcut; campaigns list with honest status; Templates link.
- Manual one-at-a-time keeps the `HandoffBar`; D2 owns that bar, D3 owns composer/statuses. Cloud off is always stated plainly: «الواتساب التلقائي ماشي مفعّل» + «شوف الشرط» — never implied.
- Counter never sees this tab; manager/owner can prepare, test-to-self and hold-to-send. All sends pass the role guard, consent/exclusion re-check, cap, quiet hours and kill switch (ADR 0009); the UI never promises delivery before a provider confirmation.
- Composer entry from People bulk or Messages → same screen; on finish it returns to Messages with a live status card. Manual batch ≤20 and labelled «واحد واحد»، never «إرسال جماعي».

## 7. More, Insights, Settings

- More is a role-filtered list of rows with one-line explanations: Insights (owner/manager), Settings (owner), Team (owner), Poster (manager+), New visitor (manager+), Export CSV (owner), Health & support (owner/manager), Language (all), «قفل للعميل» (all), Lock now (all), Install/version (all). Each row is one 56px control; no nested menus.
- Insights: 48 h return rate (n≥10), contact coverage last 24 h, queue SLA, gift usage, campaign outcomes; at most three small charts, no revenue claims; every number links to the filter that produced it. Counter hidden.
- Settings subpages, each own form + Server Action + `settings_version` optimistic check.
  - **Shop** (name AR/FR, address, phone, WhatsApp, map) · **Gift & claim** (gift name/offer/terms with AR/FR tabs, live claim preview, public-copy change confirmation).
  - **Messages** (template status, quiet hours 21:00–09:00 read-only explanation, caps owner-only, Cloud status) · **Security** (change own PIN, auto-lock info, recovery-code print, sessions/devices) · **Data** (export CSV, privacy, delete goes through People) · **About** (version, health line, support WhatsApp).
- Settings rules: only visible fields are submitted (no hidden cross-group inputs → no lost updates), dirty guard uses the existing «عندك تبديل ما تحفظش» copy, save toast + 30 s «رجّع» for gift copy, no developer residue (raw URLs, version `0.1.0`, «www.google.com»).
- No charts or export on tablet-only; everything reachable in ≤2 taps from More.

## 8. Onboarding — six steps

1. اطبع البوستر — More/Home primary, completion = poster route printed once.
2. جرّب بطاقة — shop creates one seeded `is_test` demo pass and opens `/card/[token]` in a new tab (QR visible); completion = demo pass opened.
3. امسحها وسجّل نتيجة — completion = one outcome by this staff on the demo customer.
4. جرّب واتساب — one manual handoff opened + confirmed on the demo customer (or skipped once).
5. زيد صاحبك — invite created (skippable; step 6 does not depend on it).
6. اقفل للعميل وافتح — lock event + successful unlock.
- Each step card: title, one-line why, deep link, auto check ✓, «دوز» skip; progress «2/6» on Home; resumable server-side from real rows (no local-only progress); completion timestamp stored once. Steps 1–3 are the minimum «جاهز» set; the Home banner is one row, dismissible, and never blocks the loop.
- First login after setup lands on onboarding once; subsequent logins go Home. Setup (`/shop/setup?key=`) creates the founding owner, PIN and the printed recovery code — no second setup.

## 9. Team and roles

- `/shop/team` (owner): staff rows with name, role, live state, last active, device count; invite sheet with role cards and capability bullets; 24 h single-use code shared by WhatsApp link; `/shop/join?code=` sets name + own PIN; owner can change role, reset a staff PIN, deactivate (revokes devices), and print the recovery code.
- Role surface, exactly as `06-staff-auth.md`: counter = Home, Scan, People view, outcomes, manual WhatsApp, add via scan; manager = + filters/segments/bulk, Messages, Poster, New, Insights; owner = + Settings, Team, export, delete, Cloud/spend/kill switch. Every mutation writes `audit_log.actor_staff_id`; outcomes store `staff_id`.
- Counter’s More hides Messages/Settings/Team/Insights/Export and shows a neutral «ماشي عندك صلاحية» if a URL is typed. Role changes mid-session force a reload; deactivated staff fail the guard.
- No name, phone or campaign content on a locked-screen push (ADR 0010); all staff push deep-links open `/shop` and ask for the PIN.

## 10. Lock, handoff and device behavior

- Auto-lock: 5 min hidden / 15 min idle (unchanged), plus one-tap «قفل للعميل» in the header and More that locks instantly without showing a PIN pad to the customer. Lock screen: shop name, last staff name + 6-cell PIN, «ماشي أنا؟» → staff picker; 5 attempts/15 min per staff+IP; offline verification message; no OTP, no reset backdoor.
- Handoff suspension: when a WhatsApp task is `pending` (sessionStorage marker + `whatsapp_outbox` claim), the hidden timer is suspended until «إيه»/«لا» or 30 min.
- After 30 min the app locks; unlocking restores the pending confirmation if the 10-min lease still exists, otherwise the card offers «عاود» (task was requeued) — the owner is never told a message was sent when it was not.
- `HandoffBar`: appears after `window.open` and on return-to-focus — «بعثت الرسالة لـ {name}؟» «إيه» / «لا» / «نسخ الرسالة». Popup blocked → in-app sheet with the prefilled text, «نسخ» and «افتح واتساب» retry instead of `location.assign` (today’s bug: leaving the app loses the confirmation).
- Two devices: claims are leased (10 min) so two staff cannot send the same task; the second sees «عند {staff}» and can wait or skip; no duplicate send.
- Offline: reads show the cached last snapshot with a visible reason, writes disabled («بلا شبكة. ما تسجلش درك»), queue tasks stay pending; service worker never caches secrets or staff HTML across apps.

## 11. Undo, confirmation, defaults

- One undo lane, 30 s: outcome recorded, tag add/remove, customer soft-delete, gift-copy save. The latest action wins the lane; server enforces the window with a compensating write; after undo the row returns without a reload.
- Confirmation is reserved for five things: bulk/campaign send (hold-to-send 1.5 s + typed recipient count), delete customer, Cloud/spend-cap enable (owner), deactivate staff/reset PIN, public gift-copy change (shows the claim preview). Nothing routine confirms — scan, outcome, WhatsApp open, next, filter apply never ask twice.
- Defaults: manual channel; quiet hours 21:00–09:00, send window 09:00–19:00; manual batch ≤20; one marketing message/customer/14 days; People excludes deleted/test; language AR; Home priority order; scan manual search; Cloud off until four gates green; per-section settings save.
- Guardrails visible to the owner: current queue count, last successful reminder run, kill-switch state (owner), and «N خارج الحساب» exclusion counts before any bulk action.

## 12. Plain language and never-see

- Copy source `lib/i18n/v2/shop.ts`; no string in JSX; parity/length/banned-term tests; AR is Darja, FR is standard French; dates `Africa/Algiers`, phones local 05 with `bidi` isolation, no `dir="ltr"` blocks inside RTL sentences.
- Sentence rules: verb + why + window («خاصك تتواصل معاه — الهدية تنتهي بعد 6 ساعات»); never a negation-only stat («ما تواصلناش» → «6 زوار خاصك تتواصل معاهم»); never a bare count; never a system noun; time ranges always «من 21:00 حتى 09:00» (fixes the reversed range bug).
- Term map (owner word ← system): الزوار ← customers, الرسائل ← campaigns, التذكيرات ← automations, المتابعة ← queue tasks, الواتساب التلقائي ← Cloud API, الصحة ← health check, الفلتر/الشريحة ← segment.
- Never-see (owner/manager/counter): PIN/session hashes, JWT, env names, DB ids, JSON errors, provider tokens, cron/webhook/API/template-category/PITR words, other staff PINs, deleted or test rows, spend/cap internals (counter/manager), raw consent fields (state only), delivery guarantees.
- Never-see (owner): customer checkout or claim screens inside `/shop`; the customer app never links to `/shop` except the privacy «دخول المتجر». Counter never sees Messages/Settings/Team/Insights/export.

## 13. Component contracts

| Component | Contract |
|---|---|
| `ShopShell` | Header + content + fixed lane + `ShopTabBar`; server component; role from `getStaff()`; one render for every shop route. |
| `ShopTabBar` + `ScanFab` | 4 links + centre button; active from pathname; FAB opens `?scan=1`; icon-only at <360px/≥150% text; 64px targets. |
| `HomeNextAction` | `{next, onSnooze, onConfirm}`; reason sentence client-safe copy; optimistic advance; skeleton; never renders a raw outcome kind. |
| `HomeCounters` | `[{count, label, href}]`; `<Link>` each; 0 count still navigable; one aria-label per tile. |
| `HealthLine` | `{lastRunAt, pending, cloudState}`; role-gated; always qualitative + timestamp; no jargon. |
| `PeopleFilterBar` | `{query, chips, count, onChange}`; URL-synced; debounce 300 ms; clear per chip. |
| `FilterSheet` | `{ast, onApply}`; sentence builders; live count; apply disabled at 0 rules? no — «الكل»; max 10 rules/3 groups (`07`). |
| `SegmentChips` | `{segments, activeId}`; seeded + personal; live counts; save/rename/delete rules by role. |
| `BulkBar` | `{count, selectedAll, actions}`; 64px above lane; manager+chat; typed count on delete; no counter. |
| `PersonSheet` | `{person, role, onOutcome, onHandoff, onDelete}`; one sheet for list and scan; deep-linkable `?person=`. |
| `ScanModal` | `{open, onClose, onResult}`; primer state machine; camera lifecycle; manual fallback; duplicate/not-found states; re-arms after outcome. |
| `HandoffBar` | `{task, onConfirm, onDeny, onCopy}`; persists across focus; suspends auto-lock; timeout 30 min. |
| `UndoToast` | one lane, 30 s, `{message, undo()}`; replaces BulkBar slot; screen-reader `role="status"`. |
| `SettingsSectionForm` | one section = one action; `settingsVersion`; dirty guard; success toast + optional revert. |
| `RoleGate` | `{allow, role, children}`; UI only; every action still calls `requireStaff` (missing guard = P1). |
| `OnboardingCard` | `{step, total, actionHref, onSkip}`; derived from server truth; one row on Home; never modal-blocking. |
| `StaffLockScreen` | staff picker + 6-cell PIN; attempts/countdown; «قفل للعميل» variant without names; no reset link. |

## 14. Task metrics (first-party `events`, no third-party)

- Events: `shop.home.shown|acted|snoozed`, `shop.task.completed{kind,ms,taps}`, `shop.scan.opened|detected|outcome{ms}`, `shop.followup.opened|confirmed{ms}`, `shop.handoff.opened|returned|confirmed|abandoned`, `shop.people.filter_applied`, `shop.segment.saved|used`.
- More events: `shop.bulk.preview|started|aborted`, `shop.message.confirmed`, `shop.settings.saved|error`, `shop.lock.interrupted`, `shop.undo.used`, `shop.onboarding.step_done`, `shop.role.denied`; all carry role + staff id (never a customer name in logs).
- Targets: scan→outcome p50 ≤10 s / p90 ≤20 s; follow-up open→confirmed ≤25 s and ≤2 taps; Home first tap ≤5 s from open; settings save p90 ≤30 s, errors <1%; undo ≤2 per 100 outcomes; handoff abandonment <5%; lock interruptions ≤1 per shift; bulk aborted ≤2%; onboarding 6/6 ≥80% within 7 days; People count p95 <500 ms; INP ≤200 ms.
- Every metric keys by role and by staff, never by customer name in logs; role denials must be 0 unexpected after week 1; events are aggregated by cron into Insights and never sent to a third party (ADR 0011).
- Ship gate: these numbers are measured in production build via E2E/perf harness, not asserted in a doc.

## 15. Edge cases (320 / dark / FR / 200% text)

- 320×568: tab labels ≤9 chars, FAB 56px; next-action sentence clamped to 2 lines with the full sentence in the accessible name; scan camera 180px min with manual search above the fold; `FilterSheet` full-height scroll with sticky apply; BulkBar and UndoToast share one lane (no stacking); 2×2 outcome grid ≥56px per cell.
- 200% text / 400% zoom: no fixed-height text boxes; tab bar switches to icon-only; header title truncates with a full `aria-label`; filter/settings rows wrap instead of clipping; targets grow to 64px; test at browser zoom 200% and root font-size 200% — zero horizontal scroll, zero clipped labels, no hidden save button.
- Dark: tokens only (no hard-coded hex), camera overlay contrast ≥4.5:1, lock screen readable, QR stays white-on-white when printed; poster/print surface unaffected by theme.
- FR/LTR: shop document `dir`/`lang` follow staff preference; FR labels are short (Accueil/Clients/Messages/Plus); long words (échéance, rendez-vous) wrap; AR/FR parity test; dates `fr-DZ`, times `Africa/Algiers`, phones `05…`; switching language never loses filter/selection state.
- Session/role: no session → login; unconfigured → setup; role changed or staff deactivated mid-session → reload + neutral message; two tabs on one device share the session; browser back after logout lands on login, not stale data.
- Camera: denied, no camera, torch unavailable, QR too small/too close, non-card QR («هذا ماشي QR بطاقة»), duplicate card, offline lookup; each has a manual phone path and one retry.
- Data: long names (80 chars), mixed Arabic/Latin names, foreign or mistyped phones, deleted customer opened in a tab, 0-result filters, customer with no voucher, gift used/expired between preview and action, marketing opt-out mid-batch, queue empty.
- Network: slow 3G shows skeletons, not empty states; failed action keeps input and shows «عاود»; offline writes visibly disabled; a lost response after a successful send is reconciled by the idempotency key, never double-recorded.
