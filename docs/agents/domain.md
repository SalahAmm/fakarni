# Domain docs

This repo is **single-context**.

- Canonical vocabulary: `GLOSSARY.md` at the repo root.
- Hard decisions: `docs/adr/` at the repo root.
- Do not create a `GLOSSARY-MAP.md` or per-package glossaries unless the repo becomes a real monorepo with independent bounded contexts.

## How to read

1. Use the glossary's words in code, tests, UI copy, and issues. If the code and glossary disagree, the glossary wins until an explicit decision changes it.
2. Read the relevant ADRs before changing notification channels, card identity, setup security, cron scheduling, or the offer strategy.
3. Keep the glossary pure vocabulary. Implementation details and specs belong in code, `docs/COPY.md`, `docs/runbook.md`, or ADRs.
4. Add a term only after it is used and agreed. Do not batch a glossary at the end of a session.
