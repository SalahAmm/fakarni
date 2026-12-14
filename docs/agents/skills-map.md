# Skill application map — v2.1 program

- Date: 2026-12-14
- Source of truth: the 45 `SKILL.md` files in `.agents/skills/` (40 Matt Pocock skills + 5 design skills), pinned by `skills-lock.json`.
- Rule: every skill in the folder is inventoried here; the ones that do not fit a single-shop Algerian retail PWA are marked **reviewed / not applicable** rather than forced into a task. Every applicable skill has an owner and a concrete artifact.

## Design skills (all five applied)

| Skill | Owner | Applied to |
|---|---|---|
| `impeccable` | design-qa, E16, E17 | Claim/pass and all `/shop` surfaces: hierarchy, typography, spacing, dark/RTL, empty/error/offline, native feel. Output: `docs/audit/V2-1/DESIGN-QA.md`, E17 shell fixes. |
| `ui-ux-kit` | design-qa, E16 | Design-system consistency, tokens, component audit, owner IA and customer checkout. |
| `apple-design` | design-qa, E17 | iOS-native motion/press/depth, navigation bars, sheet behavior, safe areas, optical type. |
| `break-ui` | design-qa, QA runner | Worst-case data matrix: long Arabic/French names, emoji, one-letter names, 0/999 counts, 320/200% text, missing fields; defects filed in QA/design reports. |
| `design` | design-qa, D4/E17 | Visual identity, icon/poster direction, design-token system and QA of the black/blue sign plate, brass gift treatment and shop icon set. |

## Matt Pocock + supporting skills

| Skill | Owner | Application in v2.1 |
|---|---|---|
| `ask-matt` | lead | Skill routing at task start; chose the 5 design + relevant MP skills per workstream. |
| `chief-of-staff` | lead | Program orchestration across E1–E18/D1–D5, task board, dependency/write-scope management. |
| `claude-handoff` / `handoff` | lead | Session checkpoints, failed-agent recovery, state handoff after the 4h interruption. |
| `code-review` | E13, QA2, final review | RBAC/action review, auth QA, final diff review before launch. |
| `codebase-design` | E13, E4/E5 | Auth guard seams, messaging engine interfaces, filter AST module boundary. |
| `diagnosing-bugs` | E14, E17, QA2 | Claim performance/JS budget, PWA/SW scope, failed-agent typecheck forensics. |
| `domain-modeling` | lead + E3/E4 | GLOSSARY additions (staff, campaign, segment, marketing consent, delivery state), ADRs 0008–0011. |
| `git-guardrails-claude-code` | lead | No destructive git in an uncommitted 190-file integration tree; staged/committed checkpoint before continuing. |
| `grill-with-docs` / `grill-me` / `grilling` | lead + D1–D5 | Plan stress-test, edge cases, consent/Cloud honesty, separation risks. |
| `implement` / `implement-spec` | E15, E18, E16 | Automations runner, People→Messages handoff, messaging settings. |
| `improve-codebase-architecture` | E4/E7 | Messaging primitives/read models; separating customer/shop and reminder/campaign lanes. |
| `loop-me` / `wayfinder` / `software-factory` | lead | Multi-phase loop, failed-wave recovery, production gate sequencing. |
| `perfect-docs` | lead + copywriter/E8 | `docs/COPY.md`, `docs/design/v2-1/`, runbook/observability/perf/QA docs. |
| `pr` / `triage` / `to-spec` / `to-tickets` / `retro` | lead + QA | Task board from the approved plan, bug severity/triage, release notes/retro at launch. |
| `prototype` | D1/D4 | Checkout and owner-shell interaction decisions before implementation. |
| `research` | discovery wave | Five design + ten engineering discovery briefs; current-technical facts (Next 16, WhatsApp, Meta constraints). |
| `tdd` | E13/E15/E4/E5 | Role matrix, automations, messaging worker, segments; tests green. |
| `writing-for-agents` / `writing-*` | lead | AGENTS.md, skills map, handoffs, owner/engineering docs. |
| `wait-what` | lead | Re-grounding after the long idle/failed-wave interruption before resuming. |
| `wizard` | E3/E8 | Operator recovery, deployment/WhatsApp/backup human steps documented as runbooks. |
| `migrate-to-shoehorn` | — | **Reviewed / not applicable**: no `as`-heavy test fixture backlog worth a migration. |
| `scaffold-exercises` | — | **Reviewed / not applicable**: not a teaching/exercise repo. |
| `teach` | — | **Reviewed / not applicable**: product team, not a course. |
| `to-questionnaire` | — | **Reviewed / not applicable**: no questionnaire workflow. |
| `setup-matt-pocock-skills` / `setup-pre-commit` / `setup-ts-deep-modules` | — | **Reviewed / already done**: skills are vendored/locked; CI covers formatting/typecheck; module seams recorded in ADRs. |
| `git-guardrails` duplicate | lead | Covered by the guardrails row above. |
| `writing-beats` / `writing-fragments` / `writing-shape` | copywriter | **Reviewed**: story/essay techniques only; the copy deck is product UI, so standard `copywriting`/`copy-editing` took precedence. |
| `viral-video-short-form`, `animate-expo`, `write-swift` (global/other-folder skills) | — | **Reviewed / not applicable**: no short-form video, Expo or Swift deliverable. |

## Enforcement

- Agents start each resume with `skill` loads for their assigned rows (design agents load all five).
- The design-qa pass produces `docs/audit/V2-1/DESIGN-QA.md`; the final review uses `code-review` + `tdd` + `diagnosing-bugs` and records unresolved findings.
- Non-applicable skills are reviewed rather than silently omitted; no skill is claimed as applied without an artifact.
