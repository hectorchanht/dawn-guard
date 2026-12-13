import { describe, it, expect } from 'vitest';
import * as v from 'valibot';
import {
	safeParse,
	parseOrError,
	assertValid,
	localizeError,
	messageFor,
	messageRef,
	registerMessages,
	hasMessage,
	GuardValidationError,
	DEFAULT_GUARD_OPTIONS,
	DEFAULT_GUARD_HTTP_OPTIONS,
	DEFAULT_SIGN_IN_CODE_OPTIONS,
	DEFAULT_PAGINATION_OPTIONS,
	DEFAULT_SLUG_OPTIONS,
	DEFAULT_URL_OPTIONS
} from '../src/index.js';
import {
	createSignInCodeSchema,
	createPaginationSchema,
	createSlugSchema,
	createUrlSchema,
	signInCodeSchema,
	paginationParamsSchema,
	slugSchema,
	urlSchema,
	emailSchema
} from '../src/schemas.js';
import { guardBody, parseJsonBody, validationErrorResponse, withGuard } from '../src/http.js';
import { formErrorsToGuardError } from '../src/superforms.js';

// conv-458 config surface: every option is additive, its default is
// today's behaviour, and the default lives in one frozen DEFAULT_* object
// that the code itself reads.

const jsonRequest = (body: string) =>
	new Request('https://dawn.test/api', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body
	});

describe('DEFAULT_* objects', () => {
	it('are frozen and hold today’s values', () => {
		for (const d of [
			DEFAULT_GUARD_OPTIONS,
			DEFAULT_GUARD_HTTP_OPTIONS,
			DEFAULT_SIGN_IN_CODE_OPTIONS,
			DEFAULT_PAGINATION_OPTIONS,
			DEFAULT_SLUG_OPTIONS,
			DEFAULT_URL_OPTIONS,
			DEFAULT_URL_OPTIONS.protocols
		]) {
			expect(Object.isFrozen(d)).toBe(true);
		}
		expect(DEFAULT_GUARD_OPTIONS).toEqual({ locale: 'en' });
		expect(DEFAULT_GUARD_HTTP_OPTIONS).toEqual({ locale: 'en', status: 400 });
		expect(DEFAULT_SIGN_IN_CODE_OPTIONS).toEqual({ length: 6 });
		expect(DEFAULT_PAGINATION_OPTIONS).toEqual({ defaultPage: 1, defaultPageSize: 20, maxPageSize: 100 });
		expect(DEFAULT_SLUG_OPTIONS).toEqual({ maxLength: 64 });
		expect(DEFAULT_URL_OPTIONS.protocols).toEqual(['http:', 'https:']);
	});
});

describe('locale option', () => {
	it('safeParse / parseOrError / assertValid render in the requested locale', async () => {
		const zh = safeParse(emailSchema, 'nope', { locale: 'zh-Hant' });
		expect(zh.ok).toBe(false);
		if (!zh.ok) expect(zh.error.issues[0]?.message).toBe('請輸入有效的電郵地址。');

		const zhAsync = await parseOrError(emailSchema, 'nope', { locale: 'zh-Hant' });
		if (!zhAsync.ok) expect(zhAsync.error.issues[0]?.message).toBe('請輸入有效的電郵地址。');
		else throw new Error('expected failure');

		try {
			assertValid(emailSchema, 'nope', { locale: 'zh-Hant' });
			throw new Error('expected throw');
		} catch (e) {
			expect(e).toBeInstanceOf(GuardValidationError);
			expect((e as GuardValidationError).message).toBe('請輸入有效的電郵地址。');
		}
	});

	it('defaults to English when omitted', () => {
		const en = safeParse(emailSchema, 'nope');
		if (!en.ok) expect(en.error.issues[0]?.message).toBe('Enter a valid email address.');
	});

	it('rejects an unknown locale loudly', () => {
		expect(() => safeParse(emailSchema, 'nope', { locale: 'fr' as never })).toThrow(RangeError);
	});

	it('guardBody / withGuard / invalid JSON honour the locale', async () => {
		const guarded = await guardBody(jsonRequest('{"email":"nope"}'), v.object({ email: emailSchema }), {
			locale: 'zh-Hant'
		});
		expect(guarded.ok).toBe(false);
		if (guarded.ok) return;
		const body = (await guarded.response.json()) as { error: { issues: { message: string }[] } };
		expect(body.error.issues[0]?.message).toBe('請輸入有效的電郵地址。');

		const bad = await parseJsonBody(jsonRequest('{oops'), v.object({}), { locale: 'zh-Hant' });
		if (!bad.ok) expect(bad.error.issues[0]?.message).toBe('請求內容不是有效的 JSON。');
		else throw new Error('expected failure');

		const route = withGuard(v.object({ email: emailSchema }), () => new Response('ran'), {
			locale: 'zh-Hant'
		});
		const res = await route(jsonRequest('{"email":"x"}'), undefined);
		const routeBody = (await res.json()) as { error: { issues: { message: string }[] } };
		expect(routeBody.error.issues[0]?.message).toBe('請輸入有效的電郵地址。');
	});

	it('superforms errors honour the locale', () => {
		const err = formErrorsToGuardError({ email: ['guard.email.invalid'] }, { locale: 'zh-Hant' });
		expect(err.issues).toEqual([
			{ path: 'email', message: '請輸入有效的電郵地址。', messageKey: 'guard.email.invalid' }
		]);
	});
});

describe('HTTP status option', () => {
	it('defaults to 400', async () => {
		const guarded = await guardBody(jsonRequest('{}'), v.object({ email: emailSchema }));
		if (!guarded.ok) expect(guarded.response.status).toBe(400);
		else throw new Error('expected failure');
	});

	it('guardBody / withGuard / validationErrorResponse use the given status and headers', async () => {
		const guarded = await guardBody(jsonRequest('{}'), v.object({ email: emailSchema }), {
			status: 422,
			headers: { 'x-dawn': '1' }
		});
		if (guarded.ok) throw new Error('expected failure');
		expect(guarded.response.status).toBe(422);
		expect(guarded.response.headers.get('x-dawn')).toBe('1');

		const route = withGuard(v.object({ email: emailSchema }), () => new Response('ran'), { status: 422 });
		expect((await route(jsonRequest('{}'), undefined)).status).toBe(422);

		const res = validationErrorResponse({ code: 'validation_failed', issues: [] }, undefined, { status: 409 });
		expect(res.status).toBe(409);
	});

	it('rejects a non-error status when the route is defined', () => {
		expect(() => withGuard(v.object({}), () => new Response(), { status: 200 })).toThrow(RangeError);
		expect(() => validationErrorResponse({ code: 'validation_failed', issues: [] }, undefined, { status: 302 })).toThrow(RangeError);
	});
});

describe('createSignInCodeSchema', () => {
	it('defaults to 6 digits, identical to signInCodeSchema', () => {
		expect(safeParse(createSignInCodeSchema(), '012345')).toEqual({ ok: true, data: '012345' });
		expect(safeParse(signInCodeSchema, '0123')).toEqual(safeParse(createSignInCodeSchema(), '0123'));
		const r = safeParse(signInCodeSchema, '0123');
		if (!r.ok) {
			// Default schema emits exactly today's issue: no params, today's sentence.
			expect(r.error.issues).toEqual([
				{ path: '', message: 'Enter the 6-digit code.', messageKey: 'guard.sign_in_code.invalid' }
			]);
		} else throw new Error('expected failure');
	});

	it('accepts a 4-digit code and says so in both locales', () => {
		const four = createSignInCodeSchema({ length: 4 });
		expect(safeParse(four, ' 0042 ')).toEqual({ ok: true, data: '0042' });
		const r = safeParse(four, '004200');
		if (r.ok) throw new Error('expected failure');
		expect(r.error.issues[0]).toEqual({
			path: '',
			message: 'Enter the 4-digit code.',
			messageKey: 'guard.sign_in_code.invalid',
			params: { length: '4' }
		});
		expect(localizeError(r.error, 'zh-Hant').issues[0]?.message).toBe('請輸入 4 位數字驗證碼。');
	});

	it('matches @dawn-studio/auth codeLength range 4–9', () => {
		expect(() => createSignInCodeSchema({ length: 3 })).toThrow(RangeError);
		expect(() => createSignInCodeSchema({ length: 10 })).toThrow(RangeError);
		expect(() => createSignInCodeSchema({ length: 6.5 })).toThrow(RangeError);
		expect(safeParse(createSignInCodeSchema({ length: 9 }), '123456789').ok).toBe(true);
	});
});

describe('createPaginationSchema', () => {
	it('defaults match paginationParamsSchema', () => {
		expect(safeParse(createPaginationSchema(), {})).toEqual({ ok: true, data: { page: 1, pageSize: 20 } });
		expect(safeParse(paginationParamsSchema, {})).toEqual({ ok: true, data: { page: 1, pageSize: 20 } });
	});

	it('uses the given defaults and cap, and names the cap in the message', () => {
		const p = createPaginationSchema({ defaultPage: 2, defaultPageSize: 10, maxPageSize: 50 });
		expect(safeParse(p, {})).toEqual({ ok: true, data: { page: 2, pageSize: 10 } });
		expect(safeParse(p, { pageSize: '50' })).toEqual({ ok: true, data: { page: 2, pageSize: 50 } });
		const r = safeParse(p, { pageSize: 51 });
		if (r.ok) throw new Error('expected failure');
		expect(r.error.issues[0]).toMatchObject({
			path: 'pageSize',
			message: 'Page size must be a whole number between 1 and 50.',
			messageKey: 'guard.pagination.page_size',
			params: { max: '50' }
		});
	});

	it('a larger cap admits sizes the default rejects', () => {
		expect(safeParse(paginationParamsSchema, { pageSize: 200 }).ok).toBe(false);
		expect(safeParse(createPaginationSchema({ maxPageSize: 500 }), { pageSize: 200 }).ok).toBe(true);
	});

	it('rejects inconsistent options', () => {
		expect(() => createPaginationSchema({ maxPageSize: 10 })).toThrow(RangeError); // default 20 > 10
		expect(() => createPaginationSchema({ maxPageSize: 0 })).toThrow(RangeError);
		expect(() => createPaginationSchema({ defaultPage: 0 })).toThrow(RangeError);
	});
});

describe('createSlugSchema', () => {
	it('defaults to 64 chars, like slugSchema', () => {
		const s64 = 'a'.repeat(64);
		expect(safeParse(createSlugSchema(), s64).ok).toBe(true);
		expect(safeParse(slugSchema, s64 + 'a').ok).toBe(false);
	});

	it('honours maxLength', () => {
		const s = createSlugSchema({ maxLength: 8 });
		expect(safeParse(s, 'abc-defg').ok).toBe(true);
		expect(safeParse(s, 'abc-defgh').ok).toBe(false);
		expect(safeParse(createSlugSchema({ maxLength: 128 }), 'a'.repeat(100)).ok).toBe(true);
		expect(() => createSlugSchema({ maxLength: 0 })).toThrow(RangeError);
	});
});

describe('createUrlSchema', () => {
	it('defaults to http(s), like urlSchema', () => {
		expect(safeParse(createUrlSchema(), 'https://dawn.studio').ok).toBe(true);
		const r = safeParse(urlSchema, 'ftp://dawn.studio');
		if (r.ok) throw new Error('expected failure');
		expect(r.error.issues[0]).toEqual({
			path: '',
			message: 'Enter a valid http(s) URL.',
			messageKey: 'guard.url.invalid'
		});
	});

	it('https-only rejects http and names the scheme', () => {
		const s = createUrlSchema({ protocols: ['https:'] });
		expect(safeParse(s, 'https://dawn.studio').ok).toBe(true);
		const r = safeParse(s, 'http://dawn.studio');
		if (r.ok) throw new Error('expected failure');
		expect(r.error.issues[0]?.message).toBe('Enter a valid https URL.');
	});

	it('admits a listed extra scheme', () => {
		const s = createUrlSchema({ protocols: ['https:', 'wss:'] });
		expect(safeParse(s, 'wss://dawn.studio/live').ok).toBe(true);
		expect(safeParse(urlSchema, 'wss://dawn.studio/live').ok).toBe(false);
	});

	it('rejects a malformed protocol list', () => {
		expect(() => createUrlSchema({ protocols: [] })).toThrow(RangeError);
		expect(() => createUrlSchema({ protocols: ['https'] })).toThrow(RangeError);
	});
});

describe('registerMessages', () => {
	it('makes an app key behave like a guard key, in both locales, with params', () => {
		registerMessages({
			'app.post.too_long': { en: 'Keep it under {max} characters.', 'zh-Hant': '請少於 {max} 個字元。' }
		});
		expect(hasMessage('app.post.too_long')).toBe(true);
		const schema = v.pipe(v.string(), v.maxLength(5, messageRef('app.post.too_long', { max: 5 })));
		const r = safeParse(schema, 'toolong');
		if (r.ok) throw new Error('expected failure');
		expect(r.error.issues[0]).toEqual({
			path: '',
			message: 'Keep it under 5 characters.',
			messageKey: 'app.post.too_long',
			params: { max: '5' }
		});
		expect(localizeError(r.error, 'zh-Hant').issues[0]?.message).toBe('請少於 5 個字元。');
		expect(
			formErrorsToGuardError({ body: [messageRef('app.post.too_long', { max: 5 })] }, { locale: 'zh-Hant' }).issues[0]
		).toEqual({ path: 'body', message: '請少於 5 個字元。', messageKey: 'app.post.too_long', params: { max: '5' } });
	});

	it('rejects half-translated entries and bad keys, registering nothing', () => {
		expect(() => registerMessages({ 'app.ok': { en: 'a', 'zh-Hant': 'b' }, 'app.half': { en: 'only' } as never })).toThrow(TypeError);
		expect(hasMessage('app.ok')).toBe(false);
		expect(() => registerMessages({ 'app.q?x': { en: 'a', 'zh-Hant': 'b' } })).toThrow(TypeError);
	});

	it('unknown keys still fall back to the key itself', () => {
		expect(messageFor('app.never.registered')).toBe('app.never.registered');
	});
});
