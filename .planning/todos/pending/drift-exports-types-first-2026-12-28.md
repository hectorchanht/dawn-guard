---
created: 2026-12-28
title: "The types entries in package.json exports are never used"
area: guard
severity: low
source: .planning/audits/drift-2026-12-28.md (D12)
files:
  - package.json
---

## Problem

Conditions match in order. TypeScript's `--traceResolution` prints `Matched 'exports' condition 'default'`, and publint 0.3.25 reports 8 errors. Types still resolve under `bundler` and `nodenext` (checked with a packed tarball) because each `.d.ts` sits beside its `.js`.

Evidence: `package.json:1` (`exports`: `default` comes before `types` in all four code entries)

## Solution

Put `types` first and `default` last.
