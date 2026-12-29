---
created: 2026-12-28
title: "One bad value can give two issues"
area: guard
severity: low
source: .planning/audits/coverage-2026-12-29.md (C2, C3)
files:
  - src/schemas.ts
---

## Problem

- C2: `localeTagSchema` with `en_US` returns the same `guard.locale.invalid` issue twice, because the regex and the Intl check both fail.
- C3: `dateRangeSchema` with `{ from: 'nope', to: '2026-01-01' }` returns `guard.date.invalid` on `from` and also `guard.date_range.order`. The order check compares text that is not a date. The `typeof` guards in that check never matter: removing them changes no test, because Valibot skips the check when a field has the wrong type.

A page that lists every issue shows a repeated or misleading sentence.

Evidence: `src/schemas.ts:102-114`, `src/schemas.ts:233-246`; `it.fails` C2 and C3 in `test/seams.test.ts`.

## Solution

Stop at the first failure in the locale pipe (`v.abortPipeEarly` config or one combined check). Run the order check only when both dates are valid. Then change `it.fails` to `it`.
