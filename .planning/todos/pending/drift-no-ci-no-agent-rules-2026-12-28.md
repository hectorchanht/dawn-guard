---
created: 2026-12-28
title: "No CI, and no CLAUDE.md or AGENTS.md"
area: guard
severity: medium
source: .planning/audits/drift-2026-12-28.md (D5)
files:
  - package.json
---

## Problem

Tests run only by hand or on publish. The repo's rules (read the design decisions first, `it.fails` marks a known bug, options must be listed in the README) are spread over the README and a test comment, so an agent does not load them.

Evidence: no `.github/` folder, `CLAUDE.md` or `AGENTS.md` in `git ls-files`; `package.json:1` (`prepublishOnly` is the only gate)

## Solution

Add a short AGENTS.md or CLAUDE.md with the commands and those rules, and a workflow that runs build, test and `check:config-surface`.
