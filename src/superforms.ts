// SvelteKit lane preset: sveltekit-superforms, wired to Valibot, with
// guard's error contract as the failure shape.
//
// superforms speaks Standard Schema, and Valibot is a Standard Schema
// engine — so the preset is genuinely thin: `guardAdapter` hands
// superforms the Valibot adapter for a schema, and `validateForm` wraps
// `superValidate` so a SvelteKit action gets guard's one result shape
// instead of superforms' own:
//
//   const result = await validateForm(formData, signInSchema);
//   if (!result.ok) return fail(400, { form: result.form }); // superforms lane
//   // result.error is the fleet GuardError — same shape the APIs return
//   // result.form is the SuperValidated form, for re-rendering
//
// Requires the optional peer `sveltekit-superforms` (only SvelteKit
// apps install it; the other lanes never see this module).

import { superValidate } from 'sveltekit-superforms/server';
import type { SuperValidated } from 'sveltekit-superforms';
import { valibot, type Infer } from 'sveltekit-superforms/adapters';
import type { GenericIssue, GenericSchema } from 'valibot';
import {
	resolveGuardOptions,
	toGuardIssue,
	type GuardError,
	type GuardIssue,
	type GuardOptions
} from './index.js';

type GuardFormSchema = GenericSchema<unknown, Record<string, unknown>, GenericIssue<unknown>>;

/**
 * The superforms adapter for a Valibot schema, pre-wired the Dawn way.
 * Pass it to `superValidate` anywhere superforms expects an adapter.
 */
export function guardAdapter<Schema extends GuardFormSchema>(schema: Schema) {
	return valibot(schema);
}

/**
 * Flatten a superforms `errors` object into guard issues. Superforms
 * preserves Valibot's messages verbatim — and guard schemas fail with
 * message KEYS — so key-born messages map back to key + sentence here,
 * exactly as the HTTP lane's contract does.
 */
export function formErrorsToGuardError(
	errors: Record<string, unknown>,
	options?: GuardOptions
): GuardError {
	const { locale } = resolveGuardOptions(options);
	const issues: GuardIssue[] = [];
	const walk = (node: unknown, path: string): void => {
		if (Array.isArray(node)) {
			for (const entry of node) {
				if (typeof entry !== 'string') continue;
				const issue = toGuardIssue({ message: entry }, locale);
				issues.push({ ...issue, path });
			}
			return;
		}
		if (node !== null && typeof node === 'object') {
			for (const [key, value] of Object.entries(node)) {
				if (key === '_errors') walk(value, path);
				else walk(value, path === '' ? key : `${path}.${key}`);
			}
		}
	};
	walk(errors, '');
	return { code: 'validation_failed', issues };
}

export type GuardFormResult<Schema extends GuardFormSchema> =
	| { ok: true; form: SuperValidated<Infer<Schema, 'valibot'>> }
	| { ok: false; form: SuperValidated<Infer<Schema, 'valibot'>>; error: GuardError };

/**
 * `superValidate` with guard's result shape: on success the validated
 * form; on failure the form (for re-rendering) PLUS the fleet
 * GuardError (for APIs, logs and tests — one contract everywhere).
 */
export async function validateForm<Schema extends GuardFormSchema>(
	data: FormData | URLSearchParams | URL | Request | Record<string, unknown>,
	schema: Schema,
	options?: GuardOptions
): Promise<GuardFormResult<Schema>> {
	resolveGuardOptions(options);
	const form = await superValidate(data as never, guardAdapter(schema));
	if (form.valid) return { ok: true, form };
	return { ok: false, form, error: formErrorsToGuardError(form.errors, options) };
}
