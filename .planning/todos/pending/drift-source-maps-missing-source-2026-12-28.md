---
created: 2026-12-28
title: "Published source maps point to files that are not in the package"
area: guard
severity: low
source: .planning/audits/drift-2026-12-28.md (D13)
files:
  - tsconfig.json
  - package.json
---

## Problem

`dist/*.map` name `../src/*.ts`, with no embedded source, and `npm pack --dry-run` lists no `src`. Debuggers and go-to-definition find nothing.

Evidence: `tsconfig.json:1` (`sourceMap`, `declarationMap`); `package.json:1` (`files`)

## Solution

Ship `src`, or turn the maps off.
