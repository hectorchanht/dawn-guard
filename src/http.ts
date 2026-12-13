// HTTP body validation for the fleet's two server lanes.
//
// Workers/Pages and Next route handlers both speak the standard
// `Request`/`Response` globals, so ONE implementation serves both — the
// only lane-specific piece is `withGuard`, a route-handler wrapper.
//
// THE standard 400: every Dawn API answers a validation failure with
// status 400 and this exact JSON body — the GuardResult failure shape,
// verbatim — so a client sees one contract no matter which app or lane
// rejected its payload:
//
//   { "ok": false,
//     "error": { "code": "validation_failed",
//                "issues": [{ "path": "email", "message": "…", "messageKey": "guard.email.invalid" }] } }

import type { StandardSchemaV1 } from '@standard-schema/spec';
import { DEFAULT_GUARD_HTTP_OPTIONS } from './defaults.js';
import {
	messageFor,
	parseOrError,
	resolveGuardOptions,
	type GuardError,
	type GuardOptions,
	type GuardResult
} from './index.js';

/** Options for the HTTP lane. Omitted keys take `DEFAULT_GUARD_HTTP_OPTIONS`. */
export interface GuardHttpOptions extends GuardOptions {
	/** Status of the validation-failure response, an integer 400–599. Default 400. */
	status?: number;
	/** Extra headers on the validation-failure response (e.g. CORS). Default none. */
	headers?: HeadersInit;
}

function resolveStatus(status: number | undefined): number {
	const s = status ?? DEFAULT_GUARD_HTTP_OPTIONS.status;
	if (!Number.isInteger(s) || s < 400 || s > 599) {
		throw new RangeError(
			`@dawn-studio/guard: a validation-failure status must be an integer 400–599 (got ${String(status)}).`
		);
	}
	return s;
}

/**
 * Build the standard validation-failure response (status 400 unless
 * `options.status` says otherwise, e.g. 422).
 */
export function validationErrorResponse(
	error: GuardError,
	headers?: HeadersInit,
	options: Pick<GuardHttpOptions, 'status'> = {}
): Response {
	return Response.json({ ok: false, error }, { status: resolveStatus(options.status), headers });
}

function failure(messageKey: 'guard.body.invalid_json', options?: GuardOptions): GuardResult<never> {
	const { locale } = resolveGuardOptions(options);
	return {
		ok: false,
		error: {
			code: 'validation_failed',
			issues: [{ path: '', message: messageFor(messageKey, locale), messageKey }]
		}
	};
}

/**
 * Read a request's JSON body and validate it. Malformed JSON fails with
 * the `guard.body.invalid_json` issue rather than throwing — a bad body
 * is a validation failure, not a server error.
 */
export async function parseJsonBody<T>(
	request: Request,
	schema: StandardSchemaV1<unknown, T>,
	options?: GuardOptions
): Promise<GuardResult<T>> {
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return failure('guard.body.invalid_json', options);
	}
	return parseOrError(schema, body, options);
}

export type GuardedBody<T> = { ok: true; data: T } | { ok: false; response: Response };

/**
 * Workers/Pages lane: validate a request body, and get back either the
 * typed data or the standard 400 response, ready to return.
 *
 *   const guarded = await guardBody(request, createClipSchema);
 *   if (!guarded.ok) return guarded.response;
 *   // guarded.data is typed
 */
export async function guardBody<T>(
	request: Request,
	schema: StandardSchemaV1<unknown, T>,
	options: GuardHttpOptions = {}
): Promise<GuardedBody<T>> {
	// Check the status before reading the body, so a bad option fails loudly
	// on the first request rather than only on the first invalid one.
	const status = resolveStatus(options.status);
	const result = await parseJsonBody(request, schema, options);
	if (!result.ok) {
		return { ok: false, response: validationErrorResponse(result.error, options.headers, { status }) };
	}
	return { ok: true, data: result.data };
}

/**
 * Next lane: wrap a route handler so its body is validated before it
 * runs. The handler receives the typed data; a validation failure
 * short-circuits to the standard 400 and the handler never runs.
 *
 *   export const POST = withGuard(createClipSchema, async (data, request) => { … });
 */
export function withGuard<T, Ctx = unknown>(
	schema: StandardSchemaV1<unknown, T>,
	handler: (data: T, request: Request, ctx: Ctx) => Response | Promise<Response>,
	options: GuardHttpOptions = {}
): (request: Request, ctx: Ctx) => Promise<Response> {
	// Validate options when the route is defined, not on its first request.
	resolveStatus(options.status);
	resolveGuardOptions(options);
	return async (request, ctx) => {
		const guarded = await guardBody(request, schema, options);
		if (!guarded.ok) return guarded.response;
		return handler(guarded.data, request, ctx);
	};
}
