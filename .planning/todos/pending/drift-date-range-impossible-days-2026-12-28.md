---
created: 2026-12-28
title: "dateRangeSchema accepts days that do not exist"
area: guard
severity: medium
source: .planning/audits/drift-2026-12-28.md (D3)
files:
  - src/schemas.ts
---

## Problem

`{ from: '2026-02-31', to: '2026-12-01' }` passes. `v.isoDate` checks the format only, while the message says "Enter a valid date".

Evidence: `src/schemas.ts:235-236`; `test/coverage-gaps.test.ts:239` (`it.fails`)

## Solution

Add a calendar check that the parsed date gives back the same string, then change `it.fails` to `it`.
