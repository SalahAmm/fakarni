# ADR 0004 — Setup key plus permanent server-side setup lock

- Status: Accepted
- Date: 2026-12-10

## Context

The app is deployed unconfigured and must be self-serve. If `/setup` were open, any visitor could configure the shop, claim the first PIN, and lock the real owner out. If setup could be reopened, an attacker could overwrite shop settings or reset the PIN.

## Decision

- A secret `SETUP_KEY` is generated at deployment and required by `/setup?key=...`.
- Setup is a singleton transaction: a second attempt fails atomically.
- After setup, `/setup` returns 404, every setup action rejects, and there is no PIN-reset endpoint or "reset shop" button.
- The owner can change the PIN only from the authenticated settings page, using the current PIN.
- Losing the PIN requires infrastructure-level recovery (documented in the runbook), not an app backdoor.

## Consequences

- The deployment handover must include the one-time setup URL; the key is never committed.
- The owner must keep the PIN safe.
- If the shop is sold or needs a clean reinstall, the database must be reset deliberately by an operator.
- This protects the shop from takeover better than an open wizard.
