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
import { messageFor, parseOrError, type GuardError, type GuardResult } from './index.js';

/** Build the standard 400 response for a validation failure. */
export function validationErrorResponse(error: GuardError, headers?: HeadersInit): Response {
	return Response.json({ ok: false, error }, { status: 400, headers });
}

function failure(messageKey: 'guard.body.invalid_json'): GuardResult<never> {
	return {
		ok: false,
		error: {
			code: 'validation_failed',
			issues: [{ path: '', message: messageFor(messageKey), messageKey }]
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
	schema: StandardSchemaV1<unknown, T>
): Promise<GuardResult<T>> {
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return failure('guard.body.invalid_json');
	}
	return parseOrError(schema, body);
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
	schema: StandardSchemaV1<unknown, T>
): Promise<GuardedBody<T>> {
	const result = await parseJsonBody(request, schema);
	if (!result.ok) return { ok: false, response: validationErrorResponse(result.error) };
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
	handler: (data: T, request: Request, ctx: Ctx) => Response | Promise<Response>
): (request: Request, ctx: Ctx) => Promise<Response> {
	return async (request, ctx) => {
		const guarded = await guardBody(request, schema);
		if (!guarded.ok) return guarded.response;
		return handler(guarded.data, request, ctx);
	};
}
