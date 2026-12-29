import { describe, it, expect } from 'vitest';
import * as v from 'valibot';
import { registerMessages, safeParse, toGuardIssue, type GuardResult, type StandardSchemaV1 } from '../src/index.js';
import {
	createPaginationSchema,
	createSignInCodeSchema,
	createSlugSchema,
	createUrlSchema,
	dateRangeSchema,
	emailSchema,
	localeTagSchema,
	moneyAmountSchema,
	paginationParamsSchema,
	signInCodeSchema,
	slugSchema,
	timezoneSchema,
	urlSchema
} from '../src/schemas.js';
import { guardBody, validationErrorResponse, withGuard } from '../src/http.js';
import { formErrorsToGuardError, validateForm } from '../src/superforms.js';

// Seams where a mutation run (2026-12-28) showed the code could break with
// every other test still green. See .planning/audits/coverage-2026-12-29.md.

/** Each issue as `path:messageKey`; [] when the input was accepted. */
const failures = (result: GuardResult<unknown>): string[] =>
	result.ok ? [] : result.error.issues.map((i) => `${i.path}:${i.messageKey}`);

const singleValueSchemas: [name: string, schema: StandardSchemaV1<unknown, unknown>, key: string][] = [
	['email', emailSchema, 'guard.email.invalid'],
	['sign-in code', signInCodeSchema, 'guard.sign_in_code.invalid'],
	['locale', localeTagSchema, 'guard.locale.invalid'],
	['money', moneyAmountSchema, 'guard.money.invalid'],
	['url', urlSchema, 'guard.url.invalid'],
	['slug', slugSchema, 'guard.slug.invalid'],
	['timezone', timezoneSchema, 'guard.timezone.invalid']
];

describe('every prebuilt schema fails with its own key', () => {
	it.each(singleValueSchemas)('%s: for every wrong type and for text', (_name, schema, key) => {
		for (const input of [null, undefined, true, {}, [], NaN, 1.5, 'not valid!']) {
			const found = failures(safeParse(schema, input));
			expect(found.length, String(input)).toBeGreaterThan(0);
			expect(new Set(found), String(input)).toEqual(new Set([`:${key}`]));
		}
	});

	it('pagination: wrong types name the field that failed', () => {
		for (const value of [null, true, {}, []]) {
			expect(failures(safeParse(paginationParamsSchema, { page: value, pageSize: value }))).toEqual([
				'page:guard.pagination.page',
				'pageSize:guard.pagination.page_size'
			]);
		}
	});

	it('date range: a bad end is reported on that end', () => {
		expect(failures(safeParse(dateRangeSchema, { from: 5, to: null }))).toEqual([
			'from:guard.date.invalid',
			'to:guard.date.invalid'
		]);
		expect(failures(safeParse(dateRangeSchema, { from: '2026-01-01', to: 'nope' }))).toEqual(['to:guard.date.invalid']);
	});

	it('locale: rejects a valid tag with junk around it, and a tag only Intl can refuse', () => {
		// The last one matches the regex; its repeated variant is invalid BCP 47.
		for (const tag of ['1en', 'x en', 'en-', 'zh-Hant-HK!', 'en_US', 'aa-aaaaaaaa-aaaaaaaa']) {
			expect(new Set(failures(safeParse(localeTagSchema, tag))), tag).toEqual(new Set([':guard.locale.invalid']));
		}
	});
});

describe('factory options', () => {
	it('a bad option names the factory, the option, the range and the value', () => {
		expect(() => createSignInCodeSchema({ length: 3 })).toThrow(
			'@dawn-studio/guard: createSignInCodeSchema length must be an integer 4–9 (got 3).'
		);
		expect(() => createSlugSchema({ maxLength: 0 })).toThrow('createSlugSchema maxLength must be an integer 1–∞ (got 0).');
		expect(() => createPaginationSchema({ maxPageSize: 1.5 })).toThrow('createPaginationSchema maxPageSize');
		expect(() => createPaginationSchema({ defaultPage: 0 })).toThrow('createPaginationSchema defaultPage must');
		expect(() => createPaginationSchema({ defaultPageSize: 101 })).toThrow(
			'createPaginationSchema defaultPageSize must be an integer 1–100 (got 101).'
		);
		expect(() => createUrlSchema({ protocols: ['HTTPS'] })).toThrow('(got ["HTTPS"])');
	});

	it('one bad scheme in the list is enough to reject it', () => {
		for (const bad of ['HTTPS:', 'https', '1http:', 'my_app:', 'https://']) {
			expect(() => createUrlSchema({ protocols: ['https:', bad] }), bad).toThrow(RangeError);
		}
		expect(safeParse(createUrlSchema({ protocols: ['web+dawn:'] }), 'web+dawn://x').ok).toBe(true);
	});

	it('the smallest legal values work', () => {
		expect(safeParse(createSlugSchema({ maxLength: 1 }), 'a').ok).toBe(true);
		expect(
			safeParse(createPaginationSchema({ maxPageSize: 1, defaultPageSize: 1 }), {})
		).toEqual({ ok: true, data: { page: 1, pageSize: 1 } });
	});

	it('only a non-default page-size cap travels as a param', () => {
		const issue = (max: number) => {
			const result = safeParse(createPaginationSchema({ maxPageSize: max }), { pageSize: '0' });
			return result.ok ? undefined : result.error.issues[0];
		};
		expect(issue(100)).not.toHaveProperty('params');
		expect(issue(50)).toHaveProperty('params', { max: '50' });
	});
});

describe('contract details', () => {
	it('prebuilt schemas never repeat the submitted value in the failure', () => {
		const secret = 'hunter2 SECRET';
		for (const [, schema] of singleValueSchemas) {
			const result = safeParse(schema, secret);
			expect(result.ok).toBe(false);
			expect(JSON.stringify(result)).not.toContain('SECRET');
		}
	});

	it('malformed JSON sends the full contract body, code included', async () => {
		const guarded = await guardBody(new Request('https://dawn.test', { method: 'POST', body: '{' }), emailSchema);
		if (guarded.ok) throw new Error('expected failure');
		await expect(guarded.response.json()).resolves.toEqual({
			ok: false,
			error: {
				code: 'validation_failed',
				issues: [{ path: '', message: 'Request body is not valid JSON.', messageKey: 'guard.body.invalid_json' }]
			}
		});
	});

	it('a bad status or locale is named in the error', () => {
		expect(() => validationErrorResponse({ code: 'validation_failed', issues: [] }, undefined, { status: 200 })).toThrow(
			'must be an integer 400–599 (got 200)'
		);
		// 600 must fail here, at definition: Response would only refuse it on the first bad request.
		expect(() => withGuard(emailSchema, () => new Response(), { status: 600 })).toThrow('(got 600)');
		expect(() => safeParse(emailSchema, 'x', { locale: 'fr' as never })).toThrow(
			'locale must be one of en, zh-Hant (got "fr")'
		);
	});

	it('registerMessages names the bad entry, whichever locale is missing', () => {
		for (const entry of [{ en: 'x' }, { 'zh-Hant': '甲' }, null]) {
			expect(() => registerMessages({ 'app.seam.half': entry as never })).toThrow(
				'"app.seam.half" needs both an `en` and a `zh-Hant` sentence'
			);
		}
		expect(() => registerMessages({ 'a?b': { en: 'x', 'zh-Hant': '甲' } })).toThrow('invalid key "a?b"');
	});

	it('an empty or odd issue path does not throw', () => {
		expect(toGuardIssue({ message: 'x', path: [] }).path).toBe('');
		expect(toGuardIssue({ message: 'x', path: [null as never, 'a'] }).path).toBe('null.a');
	});
});

describe('superforms lane inputs', () => {
	const schema = v.object({ email: emailSchema });
	const body = new URLSearchParams('email=nope');

	it.each([
		['URLSearchParams', () => body],
		['URL', () => new URL('https://dawn.test/?email=nope')],
		['Request', () => new Request('https://dawn.test', { method: 'POST', body })]
	])('%s gives the same failure as the HTTP lane', async (_name, data) => {
		const form = await validateForm(data(), schema);
		const api = safeParse(schema, { email: 'nope' });
		if (form.ok || api.ok) throw new Error('expected failure');
		expect(form.error).toEqual(api.error);
	});

	it('a whole-form rule keeps the empty path', async () => {
		const range = { from: '2026-02-02', to: '2026-01-01' };
		const form = await validateForm(range, dateRangeSchema);
		expect(form.ok ? [] : form.error.issues.map((i) => `${i.path}:${i.messageKey}`)).toEqual([':guard.date_range.order']);
	});

	it('null nodes in an errors object are skipped', () => {
		expect(formErrorsToGuardError({ a: null, b: { c: ['x'] } }).issues.map((i) => i.path)).toEqual(['b.c']);
	});
});

// Each test states the CORRECT behaviour and is expected to fail today.
// When the product code is fixed, Vitest reports it — change `it.fails` to `it`.
describe('known bugs (pinned in the second pass, 2026-12-28)', () => {
	it.fails('D1: form.errors, which pages render, holds sentences and not message keys', async () => {
		const result = await validateForm({ email: 'nope' }, v.object({ email: emailSchema }), { locale: 'zh-Hant' });
		expect(result.form.errors.email).toEqual(['請輸入有效的電郵地址。']);
	});

	it.fails('D7: localeTagSchema returns the canonical tag', () => {
		expect(safeParse(localeTagSchema, 'en-us')).toEqual({ ok: true, data: 'en-US' });
	});

	it.fails('D9: urlSchema accepts an uppercase scheme', () => {
		expect(safeParse(urlSchema, 'HTTPS://dawn.studio/x').ok).toBe(true);
	});

	it.fails('D10: a slug that is only too long is not told to change its characters', () => {
		const result = safeParse(slugSchema, 'a'.repeat(65));
		expect(result.ok ? '' : result.error.issues[0]?.message).not.toMatch(/^Use lowercase letters/);
	});

	it.fails('C1: a schema without its own message does not send the submitted value back', () => {
		const result = safeParse(v.object({ password: v.pipe(v.string(), v.email()) }), { password: 'hunter2' });
		expect(JSON.stringify(result)).not.toContain('hunter2');
	});

	it.fails('C2: one bad value gives one issue', () => {
		expect(failures(safeParse(localeTagSchema, 'en_US'))).toHaveLength(1);
	});

	it.fails('C3: a malformed start date is not also reported as an order problem', () => {
		expect(failures(safeParse(dateRangeSchema, { from: 'nope', to: '2026-01-01' }))).toEqual(['from:guard.date.invalid']);
	});
});
