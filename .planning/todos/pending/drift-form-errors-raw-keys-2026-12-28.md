---
created: 2026-12-28
title: "The documented SvelteKit flow shows raw message keys to users"
area: guard
severity: high
source: .planning/audits/drift-2026-12-28.md (D1)
files:
  - src/superforms.ts
  - README.en.md
  - README.md
---

## Problem

The quickstart returns `result.form` for re-rendering, but only `result.error` is translated. `form.errors` keeps the engine's text. Run on 2026-12-28 with `locale: 'zh-Hant'`: `form.errors` was `{"email":["guard.email.invalid"],"code":["guard.sign_in_code.invalid?length=4"]}`. A page that renders superforms' `$errors` prints those keys. No test looks at `form.errors`.

Evidence: `src/superforms.ts:87-89`, `src/superforms.ts:77-79`; `README.en.md:85`, `README.md:67`

## Solution

Replace the strings in `form.errors` with the sentence for the requested locale (reuse `resolveMessage`), and assert `form.errors` in `test/superforms.test.ts`.
