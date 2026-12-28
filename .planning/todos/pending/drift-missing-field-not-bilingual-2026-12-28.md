---
created: 2026-12-28
title: "A missing field or a non-object body returns the engine's English, and two catalog keys are never used"
area: guard
severity: high
source: .planning/audits/drift-2026-12-28.md (D2)
files:
  - src/messages.ts
  - src/index.ts
  - src/http.ts
---

## Problem

With `locale: 'zh-Hant'`, `{}` against `{ email }` gives `Invalid key: Expected "email" but received undefined` under the generic key `guard.invalid`; body `null` gives `Invalid type: Expected Object but received null`. `localizeError` cannot translate either. `guard.required` and `guard.body.not_object` exist for exactly these cases but nothing emits them. A missing required field is the most common API failure, and the text exposes engine wording that the README says apps never depend on.

Evidence: `src/messages.ts:50`, `src/messages.ts:58` (no other use in `src/` or `test/`); `src/index.ts:145-153`; `test/coverage-gaps.test.ts:243`, `test/coverage-gaps.test.ts:248` (both `it.fails`)

## Solution

Emit `guard.required` for a missing key and `guard.body.not_object` for a non-object body when the schema expects an object. Then change the two `it.fails` to `it`.
