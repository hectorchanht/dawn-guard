---
created: 2026-12-28
title: "Pagination accepts unsafe page numbers and throws on an explicit undefined option"
area: guard
severity: low
source: .planning/audits/drift-2026-12-28.md (D8)
files:
  - src/schemas.ts
---

## Problem

`page: '1e300'` passes as 1e+300. `createPaginationSchema({ maxPageSize: undefined })` throws because the spread overwrites the default, while the other factories use `??`.

Evidence: `src/schemas.ts:116-121`, `src/schemas.ts:129`; `test/coverage-gaps.test.ts:253`, `test/coverage-gaps.test.ts:257` (both `it.fails`)

## Solution

Add a safe-integer check to `pageValue`, and read each option with `??` as the other factories do.
