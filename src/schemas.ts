// Prebuilt, tested schemas for Dawn-common shapes.
//
// Every failure message below is a message KEY from the catalog in
// ./messages.ts (e.g. `guard.email.invalid`) — guard's helpers map the
// key back to a bilingual sentence, so every Dawn app emits identical
// wording in English and 繁中. Apps compose these into bigger schemas
// with plain Valibot; anything app-specific stays in the app.

import * as v from 'valibot';

/** An email address, trimmed and lowercased. */
export const emailSchema = v.pipe(
	v.string('guard.email.invalid'),
	v.trim(),
	v.email('guard.email.invalid'),
	v.transform((input) => input.toLowerCase())
);

/** The fleet's 6-digit sign-in code (see @dawn-studio/auth). Exactly six digits. */
export const signInCodeSchema = v.pipe(
	v.string('guard.sign_in_code.invalid'),
	v.trim(),
	v.regex(/^\d{6}$/, 'guard.sign_in_code.invalid')
);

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

const pageSizeValue = v.pipe(
	v.union([v.number(), v.string()], 'guard.pagination.page_size'),
	v.transform((input) => (typeof input === 'string' ? Number(input.trim()) : input)),
	v.integer('guard.pagination.page_size'),
	v.minValue(1, 'guard.pagination.page_size'),
	v.maxValue(100, 'guard.pagination.page_size')
);

/**
 * Pagination query params. Accepts numbers or numeric strings (query
 * strings arrive as strings) and defaults to page 1, pageSize 20.
 */
export const paginationParamsSchema = v.object({
	page: v.optional(pageValue, 1),
	pageSize: v.optional(pageSizeValue, 20)
});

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

/** An http(s) URL. Other schemes (ftp:, javascript:, data:) are rejected. */
export const urlSchema = v.pipe(
	v.string('guard.url.invalid'),
	v.trim(),
	v.url('guard.url.invalid'),
	v.check(
		(input) => input.startsWith('http://') || input.startsWith('https://'),
		'guard.url.invalid'
	)
);

/** A URL slug: lowercase letters/digits joined by single hyphens, max 64 chars. */
export const slugSchema = v.pipe(
	v.string('guard.slug.invalid'),
	v.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'guard.slug.invalid'),
	v.maxLength(64, 'guard.slug.invalid')
);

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
