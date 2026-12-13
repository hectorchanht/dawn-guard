// Prebuilt, tested schemas for Dawn-common shapes.
//
// Every failure message below is a message KEY from the catalog in
// ./messages.ts (e.g. `guard.email.invalid`) — guard's helpers map the
// key back to a bilingual sentence, so every Dawn app emits identical
// wording in English and 繁中. Apps compose these into bigger schemas
// with plain Valibot; anything app-specific stays in the app.

import * as v from 'valibot';
import {
	DEFAULT_PAGINATION_OPTIONS,
	DEFAULT_SIGN_IN_CODE_OPTIONS,
	DEFAULT_SLUG_OPTIONS,
	DEFAULT_URL_OPTIONS,
	SIGN_IN_CODE_LENGTH_RANGE
} from './defaults.js';
import { messageRef, protocolLabel } from './messages.js';

/** Options for `createSignInCodeSchema`. Omitted keys take `DEFAULT_SIGN_IN_CODE_OPTIONS`. */
export interface SignInCodeSchemaOptions {
	/** Number of digits, an integer 4–9 (the range @dawn-studio/auth `codeLength` allows). Default 6. */
	length?: number;
}

/** Options for `createPaginationSchema`. Omitted keys take `DEFAULT_PAGINATION_OPTIONS`. */
export interface PaginationSchemaOptions {
	/** Page used when the param is absent. Default 1. */
	defaultPage?: number;
	/** Page size used when the param is absent; must be ≤ `maxPageSize`. Default 20. */
	defaultPageSize?: number;
	/** Largest page size accepted. Default 100. */
	maxPageSize?: number;
}

/** Options for `createSlugSchema`. Omitted keys take `DEFAULT_SLUG_OPTIONS`. */
export interface SlugSchemaOptions {
	/** Longest slug accepted, in characters. Default 64. */
	maxLength?: number;
}

/** Options for `createUrlSchema`. Omitted keys take `DEFAULT_URL_OPTIONS`. */
export interface UrlSchemaOptions {
	/** Accepted schemes, each `scheme:` and followed by `//` in the URL. Default `['http:', 'https:']`. */
	protocols?: readonly string[];
}

function positiveInteger(name: string, value: number, min = 1, max = Number.MAX_SAFE_INTEGER): number {
	if (!Number.isInteger(value) || value < min || value > max) {
		throw new RangeError(
			`@dawn-studio/guard: ${name} must be an integer ${min}–${max === Number.MAX_SAFE_INTEGER ? '∞' : max} (got ${String(value)}).`
		);
	}
	return value;
}

/**
 * The message a factory-built schema fails with: the bare key when every
 * param is the default (so default schemas emit exactly today's issue),
 * otherwise a `messageRef` carrying only the non-default params.
 */
function refFor(key: string, params: Record<string, string>, defaults: Record<string, string>): string {
	const changed = Object.fromEntries(Object.entries(params).filter(([k, val]) => defaults[k] !== val));
	return messageRef(key, changed);
}

/** An email address, trimmed and lowercased. */
export const emailSchema = v.pipe(
	v.string('guard.email.invalid'),
	v.trim(),
	v.email('guard.email.invalid'),
	v.transform((input) => input.toLowerCase())
);

/**
 * A sign-in code of exactly `length` digits (leading zeros kept). Match
 * it to the app's @dawn-studio/auth `codeLength` — e.g.
 * `createSignInCodeSchema({ length: auth.codeLength })`.
 */
export function createSignInCodeSchema(options: SignInCodeSchemaOptions = {}) {
	const length = positiveInteger(
		'createSignInCodeSchema length',
		options.length ?? DEFAULT_SIGN_IN_CODE_OPTIONS.length,
		SIGN_IN_CODE_LENGTH_RANGE.min,
		SIGN_IN_CODE_LENGTH_RANGE.max
	);
	const message = refFor(
		'guard.sign_in_code.invalid',
		{ length: String(length) },
		{ length: String(DEFAULT_SIGN_IN_CODE_OPTIONS.length) }
	);
	return v.pipe(
		v.string(message),
		v.trim(),
		v.regex(new RegExp(`^\\d{${length}}$`), message)
	);
}

/** The fleet's default sign-in code (see @dawn-studio/auth): exactly six digits. */
export const signInCodeSchema = createSignInCodeSchema();

/** A BCP 47 locale tag, e.g. `en`, `zh-Hant`, `zh-HK`. Structurally canonicalized via Intl. */
export const localeTagSchema = v.pipe(
	v.string('guard.locale.invalid'),
	v.trim(),
	v.regex(/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/, 'guard.locale.invalid'),
	v.check((input) => {
		try {
			Intl.getCanonicalLocales(input);
			return true;
		} catch {
			return false;
		}
	}, 'guard.locale.invalid')
);

const pageValue = v.pipe(
	v.union([v.number(), v.string()], 'guard.pagination.page'),
	v.transform((input) => (typeof input === 'string' ? Number(input.trim()) : input)),
	v.integer('guard.pagination.page'),
	v.minValue(1, 'guard.pagination.page')
);

/**
 * Pagination query params `{ page, pageSize }`. Accepts numbers or numeric
 * strings (query strings arrive as strings); absent params take
 * `defaultPage` / `defaultPageSize`, and `pageSize` is capped at `maxPageSize`.
 */
export function createPaginationSchema(options: PaginationSchemaOptions = {}) {
	const o = { ...DEFAULT_PAGINATION_OPTIONS, ...options };
	const maxPageSize = positiveInteger('createPaginationSchema maxPageSize', o.maxPageSize);
	const defaultPage = positiveInteger('createPaginationSchema defaultPage', o.defaultPage);
	const defaultPageSize = positiveInteger(
		'createPaginationSchema defaultPageSize',
		o.defaultPageSize,
		1,
		maxPageSize
	);
	const sizeMessage = refFor(
		'guard.pagination.page_size',
		{ max: String(maxPageSize) },
		{ max: String(DEFAULT_PAGINATION_OPTIONS.maxPageSize) }
	);
	const pageSizeValue = v.pipe(
		v.union([v.number(), v.string()], sizeMessage),
		v.transform((input) => (typeof input === 'string' ? Number(input.trim()) : input)),
		v.integer(sizeMessage),
		v.minValue(1, sizeMessage),
		v.maxValue(maxPageSize, sizeMessage)
	);
	return v.object({
		page: v.optional(pageValue, defaultPage),
		pageSize: v.optional(pageSizeValue, defaultPageSize)
	});
}

/** The default pagination params: page 1, pageSize 20, max 100. */
export const paginationParamsSchema = createPaginationSchema();

export type PaginationParams = v.InferOutput<typeof paginationParamsSchema>;

/**
 * A money amount in MINOR units (cents): a non-negative safe integer.
 * JSON bodies must send a number — strings are rejected on purpose, so
 * an amount is never silently re-parsed by two layers differently.
 */
export const moneyAmountSchema = v.pipe(
	v.number('guard.money.invalid'),
	v.integer('guard.money.invalid'),
	v.minValue(0, 'guard.money.invalid'),
	v.safeInteger('guard.money.invalid')
);

/**
 * A URL whose scheme is one of `protocols` (each written `scheme:`, and
 * the URL must continue with `//`). Every other scheme — javascript:,
 * data:, ftp: unless listed — is rejected.
 */
export function createUrlSchema(options: UrlSchemaOptions = {}) {
	const protocols = [...(options.protocols ?? DEFAULT_URL_OPTIONS.protocols)];
	if (protocols.length === 0 || protocols.some((p) => !/^[a-z][a-z0-9+.-]*:$/.test(p))) {
		throw new RangeError(
			`@dawn-studio/guard: createUrlSchema protocols must be a non-empty list of lowercase schemes ending in ':' (got ${JSON.stringify(protocols)}).`
		);
	}
	const message = refFor(
		'guard.url.invalid',
		{ protocols: protocolLabel(protocols) },
		{ protocols: protocolLabel(DEFAULT_URL_OPTIONS.protocols) }
	);
	const prefixes = protocols.map((p) => `${p}//`);
	return v.pipe(
		v.string(message),
		v.trim(),
		v.url(message),
		v.check((input) => prefixes.some((prefix) => input.startsWith(prefix)), message)
	);
}

/** An http(s) URL. Other schemes (ftp:, javascript:, data:) are rejected. */
export const urlSchema = createUrlSchema();

/** A URL slug: lowercase letters/digits joined by single hyphens, at most `maxLength` chars. */
export function createSlugSchema(options: SlugSchemaOptions = {}) {
	const maxLength = positiveInteger(
		'createSlugSchema maxLength',
		options.maxLength ?? DEFAULT_SLUG_OPTIONS.maxLength
	);
	return v.pipe(
		v.string('guard.slug.invalid'),
		v.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'guard.slug.invalid'),
		v.maxLength(maxLength, 'guard.slug.invalid')
	);
}

/** A URL slug: lowercase letters/digits joined by single hyphens, max 64 chars. */
export const slugSchema = createSlugSchema();

/** An IANA timezone name, e.g. `America/Edmonton`, validated against Intl. */
export const timezoneSchema = v.pipe(
	v.string('guard.timezone.invalid'),
	v.trim(),
	v.check((input) => {
		try {
			Intl.DateTimeFormat('en', { timeZone: input });
			return true;
		} catch {
			return false;
		}
	}, 'guard.timezone.invalid')
);

/** An ISO date range `{ from, to }` (YYYY-MM-DD) with from ≤ to. */
export const dateRangeSchema = v.pipe(
	v.object({
		from: v.pipe(v.string('guard.date.invalid'), v.isoDate('guard.date.invalid')),
		to: v.pipe(v.string('guard.date.invalid'), v.isoDate('guard.date.invalid'))
	}),
	v.check(
		(range) =>
			!range ||
			typeof range.from !== 'string' ||
			typeof range.to !== 'string' ||
			range.from <= range.to,
		'guard.date_range.order'
	)
);

export type DateRange = v.InferOutput<typeof dateRangeSchema>;
