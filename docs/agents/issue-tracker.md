# Issue tracker

This repo uses **GitHub Issues** in `SalahAmm/fakarni` (private). The engineering skills may create, list, label, and close issues with the authenticated `gh` CLI.

## Commands

```bash
gh issue list
gh issue create --title "..." --body "..."
gh issue view <number>
gh issue comment <number> --body "..."
gh issue close <number>
```

## Rules

- One issue = one independently shippable change.
- Link the issue in the PR/commit body.
- Do not create duplicate issues for the same defect; comment on the existing one.
- PRs are not a request surface for this solo project; triage issues directly.
- A ticket is ready for an agent only when it has an acceptance check and no unresolved user-owned question.

## Wayfinding

No wayfinder map is used. Small tasks go straight to an issue; multi-session efforts are broken into child issues only when they can ship and verify independently.
