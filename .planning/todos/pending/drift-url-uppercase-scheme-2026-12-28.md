---
created: 2026-12-28
title: "urlSchema rejects a valid URL with an uppercase scheme"
area: guard
severity: low
source: .planning/audits/drift-2026-12-28.md (D9)
files:
  - src/schemas.ts
---

## Problem

`HTTPS://dawn.studio/x` fails with "Enter a valid http(s) URL.". Schemes are case-insensitive, but the check compares the raw input with a lowercase prefix. No test covers it.

Evidence: `src/schemas.ts:190-195`

## Solution

Compare the prefix without regard to case, keeping the `//` rule, and add a test.
