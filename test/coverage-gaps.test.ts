import { describe, it, expect, vi } from 'vitest';
import * as v from 'valibot';
import {
	safeParse,
	parseOrError,
	localizeError,
	messages,
	messageFor,
	messageRef,
	resolveMessage,
	registerMessages,
	isGuardMessageKey,
	hasMessage,
	protocolLabel,
	toGuardIssue,
	GuardValidationError
} from '../src/index.js';
import {
	createPaginationSchema,
	createUrlSchema,
	dateRangeSchema,
	emailSchema,
	paginationParamsSchema,
	timezoneSchema,
	urlSchema
} from '../src/schemas.js';
import { guardBody, parseJsonBody, validationErrorResponse, withGuard } from '../src/http.js';
import { formErrorsToGuardError, validateForm } from '../src/superforms.js';

// Paths the per-module suites do not reach. `registerMessages` mutates a
// process-wide catalog; Vitest isolates files, so overrides stay in here.

const bodySchema = v.object({ email: emailSchema });

const post = (body: string) => new Request('https://dawn.test/api', { method: 'POST', body });

describe('message catalog integrity', () => {
	it('every built-in key renders in both locales with no placeholder left over', () => {
		for (const key of Object.keys(messages)) {
			for (const locale of ['en', 'zh-Hant'] as const) {
				const sentence = messageFor(key, locale);
				expect(sentence, `${key} ${locale}`).not.toBe(key);
				expect(sentence, `${key} ${locale}`).not.toMatch(/[{}]/);
			}
		}
	});

	it('isGuardMessageKey is true for built-in keys only, never prototype names', () => {
		expect(isGuardMessageKey('guard.email.invalid')).toBe(true);
		expect(isGuardMessageKey('toString')).toBe(false);
		registerMessages({ 'app.gap.registered': { en: 'a', 'zh-Hant': 'b' } });
		expect(hasMessage('app.gap.registered')).toBe(true);
		expect(isGuardMessageKey('app.gap.registered')).toBe(false);
	});

	it('leaves an unknown placeholder visible instead of printing "undefined"', () => {
		registerMessages({ 'app.gap.placeholder': { en: 'Max {max}.', 'zh-Hant': '最多 {max}。' } });
		expect(messageFor('app.gap.placeholder')).toBe('Max {max}.');
		expect(messageFor('app.gap.placeholder', 'en', { max: '3' })).toBe('Max 3.');
	});

	it('overriding a guard sentence changes what schemas emit, in both locales', () => {
		registerMessages({ 'guard.slug.invalid': { en: 'Bad slug.', 'zh-Hant': '網址代稱不正確。' } });
		const error = toGuardIssue({ message: 'guard.slug.invalid' });
		expect(error.message).toBe('Bad slug.');
		expect(toGuardIssue({ message: 'guard.slug.invalid' }, 'zh-Hant').message).toBe('網址代稱不正確。');
	});
});

describe('messageRef / resolveMessage', () => {
	it('round-trips params containing the ref and query delimiters', () => {
		registerMessages({ 'app.gap.echo': { en: 'Got {value}.', 'zh-Hant': '收到 {value}。' } });
		const value = 'a?b&c=d +% $& 繁中';
		expect(resolveMessage(messageRef('app.gap.echo', { value }))).toEqual({
			messageKey: 'app.gap.echo',
			message: `Got ${value}.`,
			params: { value }
		});
	});

	it('treats a custom sentence containing "?" as a sentence, not a ref', () => {
		expect(resolveMessage('Really? Try again.')).toBeUndefined();
		expect(toGuardIssue({ message: 'Really? Try again.' })).toEqual({
			path: '',
			message: 'Really? Try again.',
			messageKey: 'guard.invalid'
		});
	});

	it('protocolLabel collapses http + https in any order, and lists the rest', () => {
		expect(protocolLabel(['https:', 'http:'])).toBe('http(s)');
		expect(protocolLabel(['http:', 'https:', 'wss:'])).toBe('http/https/wss');
	});
});

describe('engine-neutral issue mapping', () => {
	it('accepts bare Standard Schema path segments, not only Valibot { key } ones', () => {
		expect(toGuardIssue({ message: 'x', path: ['items', 0, { key: 'email' }] }).path).toBe('items.0.email');
	});

	it('GuardValidationError has a sentence even with no issues', () => {
		const error = new GuardValidationError({ code: 'validation_failed', issues: [] });
		expect(error.message).toBe('Validation failed.');
		expect(error.name).toBe('GuardValidationError');
	});

	it('parseOrError maps async check failures to the fleet shape', async () => {
		const schema = v.pipeAsync(
			v.string(),
			v.checkAsync(async () => false, 'guard.email.invalid')
		);
		await expect(parseOrError(schema as never, 'x', { locale: 'zh-Hant' })).resolves.toEqual({
			ok: false,
			error: {
				code: 'validation_failed',
				issues: [{ path: '', message: '請輸入有效的電郵地址。', messageKey: 'guard.email.invalid' }]
			}
		});
	});
});

describe('localizeError', () => {
	it('re-renders the generic catalog sentence, does not mutate its input, and rejects unknown locales', () => {
		const error = {
			code: 'validation_failed' as const,
			issues: [{ path: 'a', message: 'Invalid value.', messageKey: 'guard.invalid' }]
		};
		expect(localizeError(error, 'zh-Hant').issues[0]?.message).toBe('數值不正確。');
		expect(error.issues[0]?.message).toBe('Invalid value.');
		expect(() => localizeError(error, 'fr' as never)).toThrow(RangeError);
	});
});

describe('HTTP lane failure modes', () => {
	it('an empty or already-consumed body is a validation failure, not a throw', async () => {
		const consumed = post('{"email":"a@b.co"}');
		await consumed.text();
		for (const request of [post(''), consumed]) {
			const result = await parseJsonBody(request, bodySchema);
			expect(result.ok).toBe(false);
			if (!result.ok) expect(result.error.issues[0]?.messageKey).toBe('guard.body.invalid_json');
		}
	});

	it('valid JSON that is not an object fails with a 400', async () => {
		for (const raw of ['null', '[]', '"x"', '42']) {
			const guarded = await guardBody(post(raw), bodySchema);
			expect(guarded.ok, raw).toBe(false);
			if (!guarded.ok) expect(guarded.response.status).toBe(400);
		}
	});

	it('malformed JSON goes out with the configured status and headers', async () => {
		const route = withGuard(bodySchema, () => new Response('ran'), {
			status: 422,
			headers: { 'access-control-allow-origin': '*' }
		});
		const res = await route(post('{oops'), undefined);
		expect(res.status).toBe(422);
		expect(res.headers.get('access-control-allow-origin')).toBe('*');
		expect(res.headers.get('content-type')).toContain('application/json');
	});

	it('a bad status throws before the request body is read', async () => {
		const request = post('{"email":"a@b.co"}');
		await expect(guardBody(request, bodySchema, { status: 200 })).rejects.toThrow(RangeError);
		expect(request.bodyUsed).toBe(false);
	});

	it('accepts the status range edges and rejects just outside them', () => {
		const error = { code: 'validation_failed' as const, issues: [] };
		for (const status of [400, 599]) {
			expect(validationErrorResponse(error, undefined, { status }).status).toBe(status);
		}
		for (const status of [399, 600, 422.5, NaN]) {
			expect(() => validationErrorResponse(error, undefined, { status })).toThrow(RangeError);
		}
	});

	it('withGuard rejects a bad locale at definition and lets handler errors propagate', async () => {
		expect(() => withGuard(bodySchema, () => new Response(), { locale: 'fr' as never })).toThrow(RangeError);
		const handler = vi.fn(async () => {
			throw new Error('db down');
		});
		await expect(withGuard(bodySchema, handler)(post('{"email":"a@b.co"}'), undefined)).rejects.toThrow('db down');
	});
});

describe('schema edges', () => {
	it('url: rejects data: and a scheme that only starts with a listed one', () => {
		for (const url of ['data:text/html,<script>1</script>', 'httpsx://dawn.studio', 'http:dawn.studio']) {
			expect(safeParse(urlSchema, url).ok, url).toBe(false);
		}
	});

	it('url: a custom protocol list re-localizes with its own scheme names', () => {
		const result = safeParse(createUrlSchema({ protocols: ['https:', 'wss:'] }), 'http://dawn.studio');
		if (result.ok) throw new Error('expected failure');
		expect(localizeError(result.error, 'zh-Hant').issues[0]?.message).toBe('請輸入有效的 https/wss 網址。');
	});

	it('pagination: a blank query value is rejected, not read as 0 or the default', () => {
		for (const page of ['', '  ']) expect(safeParse(paginationParamsSchema, { page }).ok).toBe(false);
		for (const pageSize of ['', '  ']) expect(safeParse(paginationParamsSchema, { pageSize }).ok).toBe(false);
	});
});

describe('superforms lane', () => {
	it('gives array-item errors the same path as the HTTP lane', async () => {
		const schema = v.object({ items: v.array(v.object({ email: emailSchema })) });
		const data = { items: [{ email: 'a@b.co' }, { email: 'nope' }] };
		const form = await validateForm(data, schema);
		const api = safeParse(schema, data);
		if (form.ok || api.ok) throw new Error('expected failure');
		expect(form.error).toEqual(api.error);
		expect(form.error.issues[0]?.path).toBe('items.1.email');
	});

	it('keeps nested _errors on the parent path and skips non-string entries', () => {
		expect(
			formErrorsToGuardError({ tags: { _errors: ['Too many'] }, name: [undefined, 'Required'], note: undefined }).issues
		).toEqual([
			{ path: 'tags', message: 'Too many', messageKey: 'guard.invalid' },
			{ path: 'name', message: 'Required', messageKey: 'guard.invalid' }
		]);
	});

	it('validateForm localizes, and rejects a bad locale even for valid data', async () => {
		const result = await validateForm({ email: 'nope' }, bodySchema, { locale: 'zh-Hant' });
		if (result.ok) throw new Error('expected failure');
		expect(result.error.issues[0]?.message).toBe('請輸入有效的電郵地址。');
		await expect(validateForm({ email: 'a@b.co' }, bodySchema, { locale: 'fr' as never })).rejects.toThrow(RangeError);
	});
});

// Each test states the CORRECT behaviour and is expected to fail today.
// When the product code is fixed, Vitest reports it — change `it.fails` to `it`.
describe('known bugs (found 2026-12-28)', () => {
	it.fails('dateRangeSchema rejects days that do not exist', () => {
		expect(safeParse(dateRangeSchema, { from: '2026-02-31', to: '2026-12-01' }).ok).toBe(false);
	});

	it.fails('a missing field gets a bilingual catalog sentence, not the engine’s English', () => {
		const result = safeParse(bodySchema, {}, { locale: 'zh-Hant' });
		expect(result.ok ? '' : result.error.issues[0]?.message).not.toMatch(/Expected/);
	});

	it.fails('a non-object JSON body gets a bilingual catalog sentence', async () => {
		const result = await parseJsonBody(post('null'), bodySchema, { locale: 'zh-Hant' });
		expect(result.ok ? '' : result.error.issues[0]?.message).not.toMatch(/Expected/);
	});

	it.fails('createPaginationSchema treats an explicit undefined option as omitted, like the other factories', () => {
		expect(() => createPaginationSchema({ maxPageSize: undefined })).not.toThrow();
	});

	it.fails('pagination rejects a page beyond the safe-integer range', () => {
		expect(safeParse(paginationParamsSchema, { page: '1e300' }).ok).toBe(false);
	});

	it.fails('timezoneSchema rejects a UTC offset, which is not an IANA name', () => {
		expect(safeParse(timezoneSchema, '+08:00').ok).toBe(false);
	});
});
