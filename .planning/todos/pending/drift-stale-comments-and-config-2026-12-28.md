---
created: 2026-12-28
title: "Stale names, wording and config"
area: guard
severity: low
source: .planning/audits/drift-2026-12-28.md (D11)
files:
  - src/index.ts
  - src/defaults.ts
  - README.en.md
  - README.md
  - tsconfig.json
---

## Problem

(a) A comment points to `localizeIssues`; the function is `localizeError`. (b) Both READMEs say "Zod today" where the engine today is Valibot. (c) `DEFAULT_GUARD_HTTP_OPTIONS.locale` is never read: the HTTP code takes the locale from `DEFAULT_GUARD_OPTIONS`, although the README says the code reads each `DEFAULT_*` object. The values are equal today. (d) `tsconfig.json` excludes a `smoke` folder that does not exist.

Evidence: `src/index.ts:91`; `README.en.md:31`, `README.md:15`; `src/defaults.ts:21`, `README.en.md:142-143`; `tsconfig.json:1`

## Solution

Correct the comment and wording, read or derive the HTTP locale from one place, and remove `smoke`.
