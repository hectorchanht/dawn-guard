// @dawn-studio/guard — Dawn Studio's data-safety layer.
//
// Valibot is the engine; this package is everything AROUND the engine:
// prebuilt schemas for Dawn-common shapes (./schemas), ONE fleet-wide
// validation-error contract (this file), HTTP body validators for
// Workers/Pages + Next (./http), and a sveltekit-superforms preset
// (./superforms). Apps write Valibot schemas and import the guard — they
// never depend on an engine's result shape directly, so the engine can
// be swapped in exactly one place.
//
// Quick start:
//   import { safeParse } from '@dawn-studio/guard';
//   import { emailSchema } from '@dawn-studio/guard/schemas';
//   const result = safeParse(emailSchema, input);
//   if (!result.ok) return result.error; // { code: 'validation_failed', issues: [...] }

import type { StandardSchemaV1 } from '@standard-schema/spec';
import { isGuardMessageKey, messageFor } from './messages.js';

export { messages, messageFor, isGuardMessageKey } from './messages.js';
export type { GuardLocale, GuardMessage, GuardMessageKey } from './messages.js';

// Standard Schema types, re-exported so apps never need `valibot` (or
// `@standard-schema/spec`) as a direct dependency just for typing.
export type { StandardSchemaV1 } from '@standard-schema/spec';

/** One validation failure, in the only shape any Dawn app ever returns. */
export interface GuardIssue {
	/** Dot path to the failing value, e.g. `items.0.email`. Empty string = the value itself. */
	path: string;
	/** Human-readable sentence (English by default; see `localizeIssues`). */
	message: string;
	/** Stable message key for re-localization, e.g. `guard.email.invalid`. */
	messageKey: string;
}

/** The fleet-wide validation failure body. */
export interface GuardError {
	code: 'validation_failed';
	issues: GuardIssue[];
}

/** The one result shape every guard helper returns. */
export type GuardResult<T> = { ok: true; data: T } | { ok: false; error: GuardError };

/** Thrown by `assertValid`. Carries the same GuardError every helper returns. */
export class GuardValidationError extends Error {
	readonly error: GuardError;

	constructor(error: GuardError) {
		super(error.issues[0]?.message ?? 'Validation failed.');
		this.name = 'GuardValidationError';
		this.error = error;
	}
}

type UnknownIssue = {
	message: string;
	path?: ReadonlyArray<PropertyKey | { key: PropertyKey }> | undefined;
};

function issuePath(path: UnknownIssue['path']): string {
	if (!path || path.length === 0) return '';
	return path
		.map((segment) =>
			typeof segment === 'object' && segment !== null && 'key' in segment
				? String(segment.key)
				: String(segment)
		)
		.join('.');
}

function toGuardIssue(issue: UnknownIssue): GuardIssue {
	// Prebuilt guard schemas fail with their message KEY as the Valibot
	// message; map it back to key + sentence. Anything else is a custom
	// schema's own sentence and rides under the generic key.
	if (isGuardMessageKey(issue.message)) {
		return {
			path: issuePath(issue.path),
			message: messageFor(issue.message, 'en'),
			messageKey: issue.message
		};
	}
	return { path: issuePath(issue.path), message: issue.message, messageKey: 'guard.invalid' };
}

function toGuardResult<T>(
	result: StandardSchemaV1.Result<T>
): GuardResult<T> {
	if (result.issues) {
		return {
			ok: false,
			error: { code: 'validation_failed', issues: result.issues.map(toGuardIssue) }
		};
	}
	return { ok: true, data: result.value };
}

/**
 * Validate `data` against any Standard Schema (every Valibot schema is
 * one) and return the fleet result shape. Synchronous: throws if the
 * schema validates asynchronously — use `parseOrError` there.
 */
export function safeParse<T>(
	schema: StandardSchemaV1<unknown, T>,
	data: unknown
): GuardResult<T> {
	const result = schema['~standard'].validate(data);
	if (result instanceof Promise) {
		throw new Error(
			'@dawn-studio/guard: schema validates asynchronously; use parseOrError() instead of safeParse().'
		);
	}
	return toGuardResult(result);
}

/**
 * The async-capable twin of `safeParse` — same fleet result shape, for
 * schemas with async checks/refinements.
 */
export async function parseOrError<T>(
	schema: StandardSchemaV1<unknown, T>,
	data: unknown
): Promise<GuardResult<T>> {
	const result = await schema['~standard'].validate(data);
	return toGuardResult(result);
}

/**
 * Validate and return the data, or throw `GuardValidationError`
 * (carrying the same GuardError) — for lanes that prefer try/catch.
 */
export function assertValid<T>(schema: StandardSchemaV1<unknown, T>, data: unknown): T {
	const result = safeParse(schema, data);
	if (!result.ok) throw new GuardValidationError(result.error);
	return result.data;
}

/**
 * Re-render a failure's sentences in another locale, from its message
 * keys. Issues born from a message key re-localize exactly; a custom
 * schema's own sentence (which rides under the generic `guard.invalid`
 * key) is left untouched rather than overwritten with the generic copy.
 */
export function localizeError(error: GuardError, locale: 'en' | 'zh-Hant'): GuardError {
	return {
		code: error.code,
		issues: error.issues.map((issue) => {
			const keyBorn =
				isGuardMessageKey(issue.messageKey) &&
				(issue.messageKey !== 'guard.invalid' ||
					issue.message === messageFor('guard.invalid', 'en'));
			return keyBorn ? { ...issue, message: messageFor(issue.messageKey, locale) } : issue;
		})
	};
}
