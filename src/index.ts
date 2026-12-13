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
import { DEFAULT_GUARD_OPTIONS } from './defaults.js';
import {
	hasMessage,
	isGuardLocale,
	messageFor,
	resolveMessage,
	GUARD_LOCALES,
	type GuardLocale
} from './messages.js';

export {
	messages,
	messageFor,
	messageRef,
	isGuardMessageKey,
	hasMessage,
	registerMessages,
	resolveMessage,
	protocolLabel,
	isGuardLocale,
	GUARD_LOCALES
} from './messages.js';
export type {
	GuardLocale,
	GuardMessage,
	GuardMessageKey,
	GuardMessageParams,
	ResolvedMessage
} from './messages.js';
export {
	DEFAULT_GUARD_OPTIONS,
	DEFAULT_GUARD_HTTP_OPTIONS,
	DEFAULT_SIGN_IN_CODE_OPTIONS,
	SIGN_IN_CODE_LENGTH_RANGE,
	DEFAULT_PAGINATION_OPTIONS,
	DEFAULT_SLUG_OPTIONS,
	DEFAULT_URL_OPTIONS
} from './defaults.js';
// Option types of the subpath entries, re-exported (type-only: no runtime
// cost) so every option is discoverable from the root.
export type {
	SignInCodeSchemaOptions,
	PaginationSchemaOptions,
	SlugSchemaOptions,
	UrlSchemaOptions
} from './schemas.js';
export type { GuardHttpOptions } from './http.js';

/** Options every validation helper accepts. Omitted keys take `DEFAULT_GUARD_OPTIONS`. */
export interface GuardOptions {
	/** Locale the issue `message` sentences are rendered in. Default `'en'`. */
	locale?: GuardLocale;
}

/** Resolve helper options over `DEFAULT_GUARD_OPTIONS`; rejects an unknown locale. */
export function resolveGuardOptions(options?: GuardOptions): Required<GuardOptions> {
	const locale = options?.locale ?? DEFAULT_GUARD_OPTIONS.locale;
	if (!isGuardLocale(locale)) {
		throw new RangeError(
			`@dawn-studio/guard: locale must be one of ${GUARD_LOCALES.join(', ')} (got ${JSON.stringify(locale)}).`
		);
	}
	return { locale };
}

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
	/**
	 * Placeholder values the sentence was rendered with — present only when
	 * a schema was built with non-default options (e.g. a 4-digit sign-in
	 * code: `{ length: '4' }`), so `localizeError` re-renders it exactly.
	 */
	params?: Record<string, string>;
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

/**
 * Map one engine failure message to a guard issue. Prebuilt guard schemas
 * (and registered app keys) fail with a message KEY or `messageRef`; map
 * it back to key + sentence (+ params). Anything else is a custom
 * schema's own sentence and rides under the generic key.
 */
export function toGuardIssue(
	issue: UnknownIssue,
	locale: GuardLocale = DEFAULT_GUARD_OPTIONS.locale
): GuardIssue {
	const path = issuePath(issue.path);
	const resolved = resolveMessage(issue.message, locale);
	if (resolved) return { path, ...resolved };
	return { path, message: issue.message, messageKey: 'guard.invalid' };
}

function toGuardResult<T>(
	result: StandardSchemaV1.Result<T>,
	options?: GuardOptions
): GuardResult<T> {
	if (result.issues) {
		const { locale } = resolveGuardOptions(options);
		return {
			ok: false,
			error: {
				code: 'validation_failed',
				issues: result.issues.map((issue) => toGuardIssue(issue, locale))
			}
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
	data: unknown,
	options?: GuardOptions
): GuardResult<T> {
	const result = schema['~standard'].validate(data);
	if (result instanceof Promise) {
		throw new Error(
			'@dawn-studio/guard: schema validates asynchronously; use parseOrError() instead of safeParse().'
		);
	}
	return toGuardResult(result, options);
}

/**
 * The async-capable twin of `safeParse` — same fleet result shape, for
 * schemas with async checks/refinements.
 */
export async function parseOrError<T>(
	schema: StandardSchemaV1<unknown, T>,
	data: unknown,
	options?: GuardOptions
): Promise<GuardResult<T>> {
	const result = await schema['~standard'].validate(data);
	return toGuardResult(result, options);
}

/**
 * Validate and return the data, or throw `GuardValidationError`
 * (carrying the same GuardError) — for lanes that prefer try/catch.
 */
export function assertValid<T>(
	schema: StandardSchemaV1<unknown, T>,
	data: unknown,
	options?: GuardOptions
): T {
	const result = safeParse(schema, data, options);
	if (!result.ok) throw new GuardValidationError(result.error);
	return result.data;
}

/**
 * Re-render a failure's sentences in another locale, from its message
 * keys. Issues born from a message key re-localize exactly; a custom
 * schema's own sentence (which rides under the generic `guard.invalid`
 * key) is left untouched rather than overwritten with the generic copy.
 */
export function localizeError(error: GuardError, locale: GuardLocale): GuardError {
	resolveGuardOptions({ locale });
	return {
		code: error.code,
		issues: error.issues.map((issue) => {
			// A custom sentence rides under `guard.invalid`; it is key-born only
			// when it IS the catalog sentence for that key (in any locale).
			const keyBorn =
				hasMessage(issue.messageKey) &&
				(issue.messageKey !== 'guard.invalid' ||
					GUARD_LOCALES.some((l) => issue.message === messageFor('guard.invalid', l)));
			return keyBorn
				? { ...issue, message: messageFor(issue.messageKey, locale, issue.params) }
				: issue;
		})
	};
}
