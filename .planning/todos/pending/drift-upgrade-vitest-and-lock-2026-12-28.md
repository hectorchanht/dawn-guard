---
created: 2026-12-28
title: "Old vitest 2 toolchain with known vulnerabilities, and no lockfile"
area: guard
severity: medium
source: .planning/audits/drift-2026-12-28.md (D6)
files:
  - package.json
---

## Problem

`npm audit` on a temporary lockfile reports 8 vulnerabilities (3 critical, 1 high, 3 moderate, 1 low), including tinypool, vite, esbuild and cookie. These are development dependencies, not guard's own runtime dependencies. Without a lockfile, tool versions can change between runs and `npm audit` has nothing to read.

Evidence: `package.json:1` (`vitest ^2.1.0`, `@sveltejs/kit ^2.12.0`); no lockfile in `git ls-files`

## Solution

Upgrade vitest (npm proposes 5.x, a breaking change), review the kit upgrade separately, and commit a lockfile.
