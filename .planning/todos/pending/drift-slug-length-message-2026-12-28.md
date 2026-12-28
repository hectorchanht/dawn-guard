---
created: 2026-12-28
title: "A slug that is too long gets a message about characters"
area: guard
severity: low
source: .planning/audits/drift-2026-12-28.md (D10)
files:
  - src/schemas.ts
  - src/messages.ts
---

## Problem

65 letters `a` fail with "Use lowercase letters, digits and single hyphens only.", which the input already obeys. The sign-in code and page size messages do name their limit.

Evidence: `src/schemas.ts:211`, `src/messages.ts:90-93`

## Solution

Name the maximum length in the message, using `{max}` as the page size message does.
