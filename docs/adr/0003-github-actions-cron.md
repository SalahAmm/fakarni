# ADR 0003 — Hourly automation through GitHub Actions, not Vercel Cron

- Status: Accepted
- Date: 2026-12-10

## Context

The lifecycle jobs need hourly precision. Vercel Hobby's built-in cron is limited to roughly one run per day. cron-job.org would work but adds another account, another secret surface, and a dependency outside the repo. GitHub Actions is already the source host for the repo, has a free tier sufficient for one hourly job (under 2,000 private-repo minutes/month at ~5 seconds per run), and keeps the schedule reviewable in git.

## Decision

Use a GitHub Actions workflow (`cron.yml`) with `schedule: 0 * * * *` and a bearer `CRON_SECRET` to call `/api/cron/run`. Keep one daily Vercel cron as a backup safety net. The route is idempotent and lock-protected, so multiple schedulers cannot double-send.

## Consequences

- GitHub scheduled workflows can be delayed by several minutes; hourly is best-effort, not a hard SLA.
- If the repository is disabled or Actions is off, the Vercel daily cron still runs.
- The owner sees the last run in the dashboard; the route returns stats and stores `cron_runs`.
- cron-job.org remains documented in the runbook as an alternative, not the default.
