import { describe, it, expect } from 'vitest';
import * as v from 'valibot';
import {
	safeParse,
	parseOrError,
	assertValid,
	localizeError,
	GuardValidationError,
	messageFor,
	type GuardResult
} from '../src/index.js';
import { emailSchema, signInCodeSchema } from '../src/schemas.js';

// The error contract is the product: every Dawn app returns exactly
// { ok: true, data } or { ok: false, error: { code, issues[] } }.

describe('safeParse result shape', () => {
	it('returns { ok: true, data } on success', () => {
		const result = safeParse(emailSchema, '  User@Example.COM ');
		expect(result).toEqual({ ok: true, data: 'user@example.com' });
	});

	it('returns the fleet failure shape on failure', () => {
		const result = safeParse(emailSchema, 'not-an-email');
		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(result.error.code).toBe('validation_failed');
		expect(result.error.issues).toEqual([
			{ path: '', message: 'Enter a valid email address.', messageKey: 'guard.email.invalid' }
		]);
	});

	it('maps nested issue paths to dot form', () => {
		const schema = v.object({
			items: v.array(v.object({ email: emailSchema }))
		});
		const result = safeParse(schema, { items: [{ email: 'a@b.co' }, { email: 'nope' }] });
		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(result.error.issues).toHaveLength(1);
		expect(result.error.issues[0]?.path).toBe('items.1.email');
		expect(result.error.issues[0]?.messageKey).toBe('guard.email.invalid');
	});

	it('carries a custom schema sentence under the generic key', () => {
		const schema = v.pipe(v.string(), v.minLength(3, 'Too short, friend.'));
		const result = safeParse(schema, 'ab');
		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(result.error.issues[0]).toEqual({
			path: '',
			message: 'Too short, friend.',
			messageKey: 'guard.invalid'
		});
	});

	it('throws a helpful error for async schemas', async () => {
		const schema = v.pipeAsync(v.string(), v.checkAsync(async () => true));
		expect(() => safeParse(schema as never, 'x')).toThrow(/parseOrError/);
		await expect(parseOrError(schema as never, 'x')).resolves.toEqual({ ok: true, data: 'x' });
	});
});

describe('parseOrError', () => {
	it('matches safeParse on sync schemas', async () => {
		await expect(parseOrError(signInCodeSchema, '123456')).resolves.toEqual({
			ok: true,
			data: '123456'
		});
		const bad = await parseOrError(signInCodeSchema, '12345');
		expect(bad.ok).toBe(false);
	});
});

describe('assertValid', () => {
	it('returns data on success', () => {
		expect(assertValid(signInCodeSchema, '042069')).toBe('042069');
	});

	it('throws GuardValidationError carrying the same GuardError', () => {
		try {
			assertValid(signInCodeSchema, 'abc');
			expect.unreachable();
		} catch (err) {
			expect(err).toBeInstanceOf(GuardValidationError);
			const guardErr = err as GuardValidationError;
			expect(guardErr.error.code).toBe('validation_failed');
			expect(guardErr.error.issues[0]?.messageKey).toBe('guard.sign_in_code.invalid');
		}
	});
});

describe('localizeError', () => {
	it('re-renders key-born issues in zh-Hant', () => {
		const result: GuardResult<string> = safeParse(emailSchema, 'nope');
		if (result.ok) throw new Error('expected failure');
		const zh = localizeError(result.error, 'zh-Hant');
		expect(zh.issues[0]?.message).toBe('請輸入有效的電郵地址。');
		expect(zh.issues[0]?.messageKey).toBe('guard.email.invalid');
	});

	it('leaves custom sentences untouched', () => {
		const schema = v.pipe(v.string(), v.minLength(3, 'Too short, friend.'));
		const result = safeParse(schema, 'ab');
		if (result.ok) throw new Error('expected failure');
		const zh = localizeError(result.error, 'zh-Hant');
		expect(zh.issues[0]?.message).toBe('Too short, friend.');
	});
});

describe('messageFor', () => {
	it('resolves both locales and falls back to the key', () => {
		expect(messageFor('guard.email.invalid')).toBe('Enter a valid email address.');
		expect(messageFor('guard.email.invalid', 'zh-Hant')).toBe('請輸入有效的電郵地址。');
		expect(messageFor('guard.unknown.key')).toBe('guard.unknown.key');
	});
});
