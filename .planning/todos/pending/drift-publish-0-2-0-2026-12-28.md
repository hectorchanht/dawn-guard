---
created: 2026-12-28
title: "README documents 0.2.0 but npm still serves 0.1.0"
area: guard
severity: medium
source: .planning/audits/drift-2026-12-28.md (D4)
files:
  - package.json
  - README.en.md
  - README.md
---

## Problem

The published 0.1.0 has no `DEFAULT_*` object and no `create*Schema` factory (0 matches in its `dist/index.js` and `dist/schemas.js`), so the Options section fails for anyone installing from npm. The repo has no git tags either.

Evidence: `package.json:1` is 0.2.0 (commit 6645bee, 2026-12-13); `npm view @dawn-studio/guard version` prints 0.1.0; `README.en.md:139-211`

## Solution

Decide whether to fix the high findings first, then publish and tag the release.
