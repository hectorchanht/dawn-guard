import { describe, it, expect, vi } from 'vitest';
import * as v from 'valibot';
import { validationErrorResponse, parseJsonBody, guardBody, withGuard } from '../src/http.js';
import { emailSchema, moneyAmountSchema } from '../src/schemas.js';

const clipSchema = v.object({ email: emailSchema, amount: moneyAmountSchema });

function jsonRequest(body: unknown, raw?: string): Request {
	return new Request('https://clipbin.lol/api/clips', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: raw ?? JSON.stringify(body)
	});
}

// THE standard 400 body, asserted byte-for-byte in shape:
// { ok: false, error: { code: 'validation_failed', issues: [...] } }

describe('validationErrorResponse', () => {
	it('returns status 400 with the standard body', async () => {
		const res = validationErrorResponse({
			code: 'validation_failed',
			issues: [{ path: 'email', message: 'Enter a valid email address.', messageKey: 'guard.email.invalid' }]
		});
		expect(res.status).toBe(400);
		expect(res.headers.get('content-type')).toContain('application/json');
		await expect(res.json()).resolves.toEqual({
			ok: false,
			error: {
				code: 'validation_failed',
				issues: [
					{ path: 'email', message: 'Enter a valid email address.', messageKey: 'guard.email.invalid' }
				]
			}
		});
	});
});

describe('parseJsonBody', () => {
	it('returns typed data for a valid body', async () => {
		const result = await parseJsonBody(
			jsonRequest({ email: 'A@B.co', amount: 500 }),
			clipSchema
		);
		expect(result).toEqual({ ok: true, data: { email: 'a@b.co', amount: 500 } });
	});

	it('returns the fleet failure for an invalid body', async () => {
		const result = await parseJsonBody(jsonRequest({ email: 'nope', amount: -3 }), clipSchema);
		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(result.error.code).toBe('validation_failed');
		expect(result.error.issues.map((i) => i.messageKey)).toEqual(
			expect.arrayContaining(['guard.email.invalid', 'guard.money.invalid'])
		);
	});

	it('treats malformed JSON as a validation failure, not a throw', async () => {
		const result = await parseJsonBody(jsonRequest(null, '{oops'), clipSchema);
		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(result.error.issues).toEqual([
			{ path: '', message: 'Request body is not valid JSON.', messageKey: 'guard.body.invalid_json' }
		]);
	});
});

describe('guardBody (Workers/Pages lane)', () => {
	it('hands back data on success', async () => {
		const guarded = await guardBody(jsonRequest({ email: 'a@b.co', amount: 1 }), clipSchema);
		expect(guarded.ok).toBe(true);
		if (guarded.ok) expect(guarded.data.amount).toBe(1);
	});

	it('hands back the standard 400 response on failure', async () => {
		const guarded = await guardBody(jsonRequest({ email: 'nope', amount: 1 }), clipSchema);
		expect(guarded.ok).toBe(false);
		if (!guarded.ok) {
			expect(guarded.response.status).toBe(400);
			const body = (await guarded.response.json()) as { ok: boolean; error: { code: string } };
			expect(body.ok).toBe(false);
			expect(body.error.code).toBe('validation_failed');
		}
	});
});

describe('withGuard (Next lane)', () => {
	it('calls the handler with typed data and passes ctx through', async () => {
		const handler = vi.fn(async (data: { email: string; amount: number }, _req: Request, ctx: { params: { id: string } }) =>
			Response.json({ got: data, id: ctx.params.id })
		);
		const POST = withGuard(clipSchema, handler);
		const res = await POST(jsonRequest({ email: 'a@b.co', amount: 7 }), { params: { id: 'x1' } });
		expect(res.status).toBe(200);
		await expect(res.json()).resolves.toEqual({ got: { email: 'a@b.co', amount: 7 }, id: 'x1' });
		expect(handler).toHaveBeenCalledOnce();
	});

	it('short-circuits to the standard 400 and never runs the handler', async () => {
		const handler = vi.fn(async () => Response.json({ unreachable: true }));
		const POST = withGuard(clipSchema, handler);
		const res = await POST(jsonRequest({ email: 'bad', amount: 7 }), undefined);
		expect(res.status).toBe(400);
		expect(handler).not.toHaveBeenCalled();
	});
});
