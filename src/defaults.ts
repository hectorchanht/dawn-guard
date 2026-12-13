// Every option default @dawn-studio/guard has, in one place.
//
// Each object is frozen and exported (re-exported from the package root),
// and the code itself reads these values — there is no second copy of any
// literal. Callers can read or spread them:
//
//   createPaginationSchema({ ...DEFAULT_PAGINATION_OPTIONS, maxPageSize: 50 })
//
// This module has no runtime imports, so the root entry stays engine-free.

import type { GuardLocale } from './messages.js';

/** Defaults for every validation helper (`safeParse`, `parseOrError`, `assertValid`, …). */
export const DEFAULT_GUARD_OPTIONS = Object.freeze({
	/** Locale the issue `message` sentences are rendered in. */
	locale: 'en' as GuardLocale
});

/** Defaults for the HTTP lane (`guardBody`, `withGuard`, `validationErrorResponse`). */
export const DEFAULT_GUARD_HTTP_OPTIONS = Object.freeze({
	locale: DEFAULT_GUARD_OPTIONS.locale,
	/** HTTP status of the standard validation-failure response. */
	status: 400
});

/** Defaults for `createSignInCodeSchema` — matches @dawn-studio/auth's `codeLength` default. */
export const DEFAULT_SIGN_IN_CODE_OPTIONS = Object.freeze({
	/** Number of digits; @dawn-studio/auth allows 4–9. */
	length: 6
});

/** Inclusive range `createSignInCodeSchema` accepts for `length` (same as @dawn-studio/auth `codeLength`). */
export const SIGN_IN_CODE_LENGTH_RANGE = Object.freeze({ min: 4, max: 9 });

/** Defaults for `createPaginationSchema`. */
export const DEFAULT_PAGINATION_OPTIONS = Object.freeze({
	/** Page used when the param is absent. */
	defaultPage: 1,
	/** Page size used when the param is absent. */
	defaultPageSize: 20,
	/** Largest page size accepted. */
	maxPageSize: 100
});

/** Defaults for `createSlugSchema`. */
export const DEFAULT_SLUG_OPTIONS = Object.freeze({
	/** Longest slug accepted, in characters. */
	maxLength: 64
});

/** Defaults for `createUrlSchema`. */
export const DEFAULT_URL_OPTIONS = Object.freeze({
	/** Schemes accepted, each written `scheme:` and followed by `//` in the URL. */
	protocols: Object.freeze(['http:', 'https:']) as readonly string[]
});
