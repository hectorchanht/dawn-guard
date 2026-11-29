# @dawn-studio/guard

**Dawn Studio's data-safety layer** — every Dawn app's inbound and
outbound data validation behind one Dawn-owned surface, so the fleet
guards its trust boundaries the same way everywhere.

[Valibot](https://valibot.dev) is the engine (a real dependency). This
package deliberately does **not** mirror Valibot's schema API — apps
write plain Valibot schemas. Guard's value is everything around the
engine:

- **Prebuilt schemas** for Dawn-common shapes (`./schemas`): email,
  6-digit sign-in code, locale tag, pagination params, money amount,
  URL, slug, IANA timezone, date range — each tested, each failing with
  a stable bilingual (English + 繁中） message key.
- **One error contract**: every helper returns
  `{ ok: true, data }` or
  `{ ok: false, error: { code: 'validation_failed', issues: [{ path, message, messageKey }] } }`.
  No app ever invents its own validation-failure shape again.
- **The standard 400**: `./http` turns a failure into the exact JSON
  body every Dawn API returns, and validates request bodies for both
  server lanes (Workers/Pages and Next route handlers).
- **A superforms preset** (`./superforms`): sveltekit-superforms wired
  to Valibot with the same error contract, for the SvelteKit lane.
- **Standard Schema types re-exported**, so apps never need `valibot`
  as a direct dependency just for typing.

Because apps import the guard and not the engine's result shapes, an
engine swap (Zod today, something else tomorrow) happens in exactly one
place — the same singleton-intake pattern as `@dawn-studio/astryx-theme`.

---

## Quickstart — Workers / Pages

```ts
import { guardBody } from '@dawn-studio/guard/http';
import { emailSchema } from '@dawn-studio/guard/schemas';
import * as v from 'valibot'; // or compose guard schemas only

const subscribeSchema = v.object({ email: emailSchema });

export async function onRequestPost({ request }: { request: Request }) {
  const guarded = await guardBody(request, subscribeSchema);
  if (!guarded.ok) return guarded.response; // the standard 400, ready to return
  // guarded.data.email is typed, trimmed, lowercased
}
```

Malformed JSON is a validation failure (`guard.body.invalid_json`),
never a 500.

## Quickstart — Next route handlers

```ts
import { withGuard } from '@dawn-studio/guard/http';
import { moneyAmountSchema } from '@dawn-studio/guard/schemas';
import * as v from 'valibot';

const chargeSchema = v.object({ amount: moneyAmountSchema });

export const POST = withGuard(chargeSchema, async (data, request) => {
  // data.amount is a non-negative minor-unit integer — guaranteed.
  return Response.json({ ok: true });
});
// A bad body short-circuits to the standard 400; the handler never runs.
```

## Quickstart — SvelteKit (superforms)

```ts
// +page.server.ts — requires the optional peer `sveltekit-superforms`
import { validateForm } from '@dawn-studio/guard/superforms';
import { emailSchema, signInCodeSchema } from '@dawn-studio/guard/schemas';
import { fail } from '@sveltejs/kit';
import * as v from 'valibot';

const signInSchema = v.object({ email: emailSchema, code: signInCodeSchema });

export const actions = {
  default: async ({ request }) => {
    const result = await validateForm(await request.formData(), signInSchema);
    if (!result.ok) return fail(400, { form: result.form });
    // result.error (on failure) is the same GuardError the APIs return.
  }
};
```

Or hand superforms the adapter directly:
`superValidate(data, guardAdapter(mySchema))`.

## The error contract

```ts
import { safeParse } from '@dawn-studio/guard';

const result = safeParse(emailSchema, input);
// { ok: true, data: 'user@example.com' }
// { ok: false, error: {
//     code: 'validation_failed',
//     issues: [{ path: '', message: 'Enter a valid email address.',
//                messageKey: 'guard.email.invalid' }] } }
```

- `safeParse(schema, data)` — sync; `parseOrError` — async-capable twin.
- `assertValid(schema, data)` — returns data or throws
  `GuardValidationError` (carrying the same `GuardError`).
- `localizeError(error, 'zh-Hant')` — re-renders key-born issue
  sentences from their message keys; custom sentences pass through.
- Helpers accept **any Standard Schema**, not just Valibot schemas —
  Valibot is the engine guard ships and tests, not a lock-in.

## Schemas (`@dawn-studio/guard/schemas`)

| Schema | Shape |
| --- | --- |
| `emailSchema` | email, trimmed + lowercased |
| `signInCodeSchema` | exactly 6 digits (leading zeros kept) |
| `localeTagSchema` | BCP 47 tag, Intl-canonical (`en`, `zh-Hant`, …) |
| `paginationParamsSchema` | `{ page ≥ 1 = 1, pageSize 1–100 = 20 }`, numeric strings coerced |
| `moneyAmountSchema` | non-negative safe integer, **minor units**; strings rejected on purpose |
| `urlSchema` | http(s) only |
| `slugSchema` | lowercase/digits/single hyphens, ≤ 64 chars |
| `timezoneSchema` | IANA name, validated against Intl |
| `dateRangeSchema` | `{ from, to }` ISO dates, `from ≤ to` |

Every message lives in one bilingual catalog (`messages` /
`messageFor(key, locale)`), keyed `guard.*` — fix copy once, centrally.

---

## Design decisions (2026-11-29 — read before changing)

**Thin wrapper, engine as dependency.** The rejected alternative —
re-implementing or mirroring Valibot's schema API 1:1 — would freeze a
second-rate copy of a fast-moving API and break the moment Valibot
ships a feature. Instead: Valibot is a real dependency, apps write
Valibot schemas, and guard owns only what is genuinely Dawn's — the
common schemas, the error contract, the HTTP shapes, the form preset.

**Validation goes through `~standard.validate`, not Valibot's own
result type.** The helpers accept any Standard Schema and translate its
issues into the fleet contract. That is what makes the engine swappable
in one place: guard's public surface never mentions a Valibot type
except where a schema is literally a Valibot schema.

**Wrong type = same message as wrong format.** Each prebuilt schema's
base type check carries the schema's message key, so `123456` (number)
for a sign-in code fails with "Enter the 6-digit code", not a generic
type error. One message per shape, whatever the client sent.

**Money is numbers in minor units, never strings.** A string amount
would be re-parsed by two layers differently sooner or later; the
schema rejects it at the boundary.

**The superforms subpath imports from `sveltekit-superforms/server`.**
The package root entry drags in a client debug component
(`SuperDebug.svelte`) that non-Svelte environments cannot load; the
server entry is the canonical import for actions anyway. Its one
`$app/server` side-effect import resolves natively inside a SvelteKit
app (this repo's tests stub it — see `vitest.config.ts`).

## Tests

`npm test` — Vitest. The suite covers every prebuilt schema (accept +
reject paths, per-field message keys), the error contract (shape,
nested dot paths, async schemas, localization), the HTTP helpers
(including the standard-400 body asserted exactly and malformed-JSON
handling), and the superforms preset against the real `superValidate`.

## License

Apache-2.0. Valibot is MIT-licensed and remains a regular dependency —
nothing of it is vendored here.
