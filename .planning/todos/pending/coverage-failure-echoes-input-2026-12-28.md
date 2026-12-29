---
created: 2026-12-28
title: "A schema without its own message sends the submitted value back"
area: guard
severity: medium
source: .planning/audits/coverage-2026-12-29.md (C1)
files:
  - src/index.ts
---

## Problem

When an app's Valibot rule has no message, Valibot's default sentence goes into the failure, and it quotes the input. `v.object({ password: v.pipe(v.string(), v.email()) })` with `hunter2` gives `Invalid email: Received "hunter2"`. That text is in the 400 body and in any log of the GuardError. Guard's own schemas do not do this (tested in `test/seams.test.ts`).

Evidence: `src/index.ts`, `toGuardIssue` (last line passes `issue.message` through); `it.fails` C1 in `test/seams.test.ts`.

## Solution

Fix together with `drift-missing-field-not-bilingual-2026-12-28.md`: both come from passing engine sentences through. Map an engine default sentence to `guard.required` or `guard.invalid`, and keep only sentences the app wrote. Then change `it.fails` to `it`.
