import { describe, it, expect } from 'vitest';
import { safeParse } from '../src/index.js';
import {
	emailSchema,
	signInCodeSchema,
	localeTagSchema,
	paginationParamsSchema,
	moneyAmountSchema,
	urlSchema,
	slugSchema,
	timezoneSchema,
	dateRangeSchema
} from '../src/schemas.js';

function failsWith(result: ReturnType<typeof safeParse>, messageKey: string) {
	expect(result.ok).toBe(false);
	if (result.ok) return;
	expect(result.error.issues.map((i) => i.messageKey)).toContain(messageKey);
}

describe('emailSchema', () => {
	it('accepts, trims and lowercases', () => {
		expect(safeParse(emailSchema, '  Hector@DawnStudio.app ')).toEqual({
			ok: true,
			data: 'hector@dawnstudio.app'
		});
	});
	it('rejects non-emails with its key', () => {
		failsWith(safeParse(emailSchema, 'not-an-email'), 'guard.email.invalid');
		failsWith(safeParse(emailSchema, ''), 'guard.email.invalid');
		failsWith(safeParse(emailSchema, 42), 'guard.email.invalid');
	});
});

describe('signInCodeSchema', () => {
	it('accepts exactly six digits, keeping leading zeros', () => {
		expect(safeParse(signInCodeSchema, '042069')).toEqual({ ok: true, data: '042069' });
		expect(safeParse(signInCodeSchema, ' 123456 ')).toEqual({ ok: true, data: '123456' });
	});
	it('rejects wrong lengths, letters and numbers-as-numbers', () => {
		failsWith(safeParse(signInCodeSchema, '12345'), 'guard.sign_in_code.invalid');
		failsWith(safeParse(signInCodeSchema, '1234567'), 'guard.sign_in_code.invalid');
		failsWith(safeParse(signInCodeSchema, 'abcdef'), 'guard.sign_in_code.invalid');
		failsWith(safeParse(signInCodeSchema, 123456), 'guard.sign_in_code.invalid');
	});
});

describe('localeTagSchema', () => {
	it('accepts BCP 47 tags', () => {
		for (const tag of ['en', 'zh-Hant', 'zh-HK', 'en-US', 'yue-Hant-HK']) {
			expect(safeParse(localeTagSchema, tag)).toEqual({ ok: true, data: tag });
		}
	});
	it('rejects junk', () => {
		failsWith(safeParse(localeTagSchema, 'not a locale'), 'guard.locale.invalid');
		failsWith(safeParse(localeTagSchema, 'e'), 'guard.locale.invalid');
		failsWith(safeParse(localeTagSchema, 'en_US'), 'guard.locale.invalid');
		failsWith(safeParse(localeTagSchema, ''), 'guard.locale.invalid');
	});
});

describe('paginationParamsSchema', () => {
	it('defaults to page 1, pageSize 20', () => {
		expect(safeParse(paginationParamsSchema, {})).toEqual({
			ok: true,
			data: { page: 1, pageSize: 20 }
		});
	});
	it('coerces numeric strings from query params', () => {
		expect(safeParse(paginationParamsSchema, { page: '3', pageSize: '50' })).toEqual({
			ok: true,
			data: { page: 3, pageSize: 50 }
		});
	});
	it('rejects out-of-range and non-numeric values with per-field keys', () => {
		failsWith(safeParse(paginationParamsSchema, { page: 0 }), 'guard.pagination.page');
		failsWith(safeParse(paginationParamsSchema, { page: 'x' }), 'guard.pagination.page');
		failsWith(safeParse(paginationParamsSchema, { page: 1.5 }), 'guard.pagination.page');
		failsWith(safeParse(paginationParamsSchema, { pageSize: 101 }), 'guard.pagination.page_size');
		failsWith(safeParse(paginationParamsSchema, { pageSize: 0 }), 'guard.pagination.page_size');
	});
});

describe('moneyAmountSchema', () => {
	it('accepts non-negative minor-unit integers', () => {
		expect(safeParse(moneyAmountSchema, 0)).toEqual({ ok: true, data: 0 });
		expect(safeParse(moneyAmountSchema, 1999)).toEqual({ ok: true, data: 1999 });
	});
	it('rejects negatives, fractions, strings and unsafe integers', () => {
		failsWith(safeParse(moneyAmountSchema, -1), 'guard.money.invalid');
		failsWith(safeParse(moneyAmountSchema, 19.99), 'guard.money.invalid');
		failsWith(safeParse(moneyAmountSchema, '1999'), 'guard.money.invalid');
		failsWith(safeParse(moneyAmountSchema, Number.MAX_SAFE_INTEGER + 1), 'guard.money.invalid');
	});
});

describe('urlSchema', () => {
	it('accepts http(s) URLs', () => {
		expect(safeParse(urlSchema, 'https://dawnstudio.app/x')).toEqual({
			ok: true,
			data: 'https://dawnstudio.app/x'
		});
	});
	it('rejects other schemes and non-URLs', () => {
		failsWith(safeParse(urlSchema, 'ftp://example.com'), 'guard.url.invalid');
		failsWith(safeParse(urlSchema, 'javascript:alert(1)'), 'guard.url.invalid');
		failsWith(safeParse(urlSchema, 'not a url'), 'guard.url.invalid');
	});
});

describe('slugSchema', () => {
	it('accepts lowercase hyphenated slugs', () => {
		expect(safeParse(slugSchema, 'my-first-post-2')).toEqual({
			ok: true,
			data: 'my-first-post-2'
		});
	});
	it('rejects uppercase, spaces, edge/double hyphens and overlength', () => {
		failsWith(safeParse(slugSchema, 'MyPost'), 'guard.slug.invalid');
		failsWith(safeParse(slugSchema, 'my post'), 'guard.slug.invalid');
		failsWith(safeParse(slugSchema, '-lead'), 'guard.slug.invalid');
		failsWith(safeParse(slugSchema, 'double--hyphen'), 'guard.slug.invalid');
		failsWith(safeParse(slugSchema, 'a'.repeat(65)), 'guard.slug.invalid');
	});
});

describe('timezoneSchema', () => {
	it('accepts IANA names', () => {
		for (const tz of ['America/Edmonton', 'UTC', 'Asia/Hong_Kong']) {
			expect(safeParse(timezoneSchema, tz)).toEqual({ ok: true, data: tz });
		}
	});
	it('rejects non-zones', () => {
		failsWith(safeParse(timezoneSchema, 'Mars/Olympus'), 'guard.timezone.invalid');
		failsWith(safeParse(timezoneSchema, ''), 'guard.timezone.invalid');
		failsWith(safeParse(timezoneSchema, 'GMT+8'), 'guard.timezone.invalid');
	});
});

describe('dateRangeSchema', () => {
	it('accepts an ordered range, including a single day', () => {
		expect(safeParse(dateRangeSchema, { from: '2026-11-01', to: '2026-11-29' })).toEqual({
			ok: true,
			data: { from: '2026-11-01', to: '2026-11-29' }
		});
		expect(safeParse(dateRangeSchema, { from: '2026-11-29', to: '2026-11-29' }).ok).toBe(true);
	});
	it('rejects bad dates with the date key and reversed ranges with the order key', () => {
		failsWith(safeParse(dateRangeSchema, { from: '2026-13-01', to: '2026-11-29' }), 'guard.date.invalid');
		failsWith(safeParse(dateRangeSchema, { from: '29/11/2026', to: '2026-11-29' }), 'guard.date.invalid');
		failsWith(
			safeParse(dateRangeSchema, { from: '2026-11-29', to: '2026-11-01' }),
			'guard.date_range.order'
		);
	});
});
