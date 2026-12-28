---
created: 2026-12-28
title: "Locale tags are not canonicalized as documented, and timezone accepts offsets"
area: guard
severity: low
source: .planning/audits/drift-2026-12-28.md (D7)
files:
  - src/schemas.ts
  - README.en.md
  - README.md
---

## Problem

The code comment and both READMEs say the locale is Intl-canonical, but the schema only checks it: `en-us`, `ZH-hant` and `iw` come out unchanged. `timezoneSchema` accepts `+08:00`, which is not an IANA name, and returns `america/edmonton` unchanged. Apps comparing these strings can miss a match.

Evidence: `src/schemas.ts:101-114`, `README.en.md:121`, `README.md:99`; `src/schemas.ts:219-230`, `test/coverage-gaps.test.ts:261` (`it.fails`)

## Solution

Return the canonical locale with a transform, or correct the docs. Reject offsets in `timezoneSchema`.
