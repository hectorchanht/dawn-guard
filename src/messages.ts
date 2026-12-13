// Bilingual message catalog for every guard message key.
//
// Each prebuilt schema in @dawn-studio/guard fails with a stable message
// KEY (never a hard-coded sentence). The English + 繁中 copy for each key
// lives here, in exactly one place, so an app renders the same wording in
// both languages fleet-wide — and the copy can be fixed once, centrally.
//
// Apps that render their own UI copy use `messageKey` from a GuardIssue
// and look the sentence up here (or in their own catalog keyed the same
// way). API responses carry the English sentence in `message` plus the
// key, so a client can re-localize.
//
// Sentences may carry `{name}` placeholders (e.g. the sign-in code's
// `{length}`). A schema built with non-default options fails with a
// message REF — the key plus its params, `guard.sign_in_code.invalid?length=4`
// (see `messageRef`) — and the params ride on the issue so the sentence
// re-localizes exactly. Placeholders with no param fall back to the
// defaults in ./defaults.ts, so a default schema renders today's copy.
//
// The catalog is extensible: `registerMessages` adds an app's own keys
// (or overrides guard's copy) for the whole process / isolate.

import {
	DEFAULT_GUARD_OPTIONS,
	DEFAULT_PAGINATION_OPTIONS,
	DEFAULT_SIGN_IN_CODE_OPTIONS,
	DEFAULT_URL_OPTIONS
} from './defaults.js';

/** Every locale the catalog carries a sentence for. */
export const GUARD_LOCALES = Object.freeze(['en', 'zh-Hant'] as const);

export type GuardLocale = (typeof GUARD_LOCALES)[number];

/** True when a value is a locale the catalog carries. */
export function isGuardLocale(value: unknown): value is GuardLocale {
	return (GUARD_LOCALES as readonly unknown[]).includes(value);
}

export interface GuardMessage {
	en: string;
	'zh-Hant': string;
}

export const messages = {
	'guard.invalid': {
		en: 'Invalid value.',
		'zh-Hant': '數值不正確。'
	},
	'guard.required': {
		en: 'This field is required.',
		'zh-Hant': '此欄必填。'
	},
	'guard.body.invalid_json': {
		en: 'Request body is not valid JSON.',
		'zh-Hant': '請求內容不是有效的 JSON。'
	},
	'guard.body.not_object': {
		en: 'Request body must be a JSON object.',
		'zh-Hant': '請求內容必須是 JSON 物件。'
	},
	'guard.email.invalid': {
		en: 'Enter a valid email address.',
		'zh-Hant': '請輸入有效的電郵地址。'
	},
	'guard.sign_in_code.invalid': {
		en: 'Enter the {length}-digit code.',
		'zh-Hant': '請輸入 {length} 位數字驗證碼。'
	},
	'guard.locale.invalid': {
		en: 'Enter a valid locale tag, e.g. en or zh-Hant.',
		'zh-Hant': '請輸入有效的語言標籤，例如 en 或 zh-Hant。'
	},
	'guard.pagination.page': {
		en: 'Page must be a whole number of 1 or more.',
		'zh-Hant': '頁碼必須是 1 或以上的整數。'
	},
	'guard.pagination.page_size': {
		en: 'Page size must be a whole number between 1 and {max}.',
		'zh-Hant': '每頁數量必須是 1 至 {max} 之間的整數。'
	},
	'guard.money.invalid': {
		en: 'Enter a valid amount (a non-negative whole number of minor units).',
		'zh-Hant': '請輸入有效金額（非負整數，以最小貨幣單位計）。'
	},
	'guard.url.invalid': {
		en: 'Enter a valid {protocols} URL.',
		'zh-Hant': '請輸入有效的 {protocols} 網址。'
	},
	'guard.slug.invalid': {
		en: 'Use lowercase letters, digits and single hyphens only.',
		'zh-Hant': '只可使用小寫字母、數字和單個連字號。'
	},
	'guard.timezone.invalid': {
		en: 'Enter a valid IANA timezone, e.g. America/Edmonton.',
		'zh-Hant': '請輸入有效的 IANA 時區，例如 America/Edmonton。'
	},
	'guard.date.invalid': {
		en: 'Enter a valid date (YYYY-MM-DD).',
		'zh-Hant': '請輸入有效日期（YYYY-MM-DD）。'
	},
	'guard.date_range.order': {
		en: 'Start date must be on or before the end date.',
		'zh-Hant': '開始日期必須早於或等於結束日期。'
	}
} as const satisfies Record<string, GuardMessage>;

export type GuardMessageKey = keyof typeof messages;

/** Params a message sentence is rendered with, e.g. `{ length: '4' }`. */
export type GuardMessageParams = Record<string, string>;

/**
 * The label a protocol list renders as in `guard.url.invalid`:
 * `http(s)` for http + https, otherwise the scheme names joined by `/`.
 */
export function protocolLabel(protocols: readonly string[]): string {
	const names = protocols.map((p) => p.replace(/:$/, ''));
	const set = new Set(names);
	if (set.size === 2 && set.has('http') && set.has('https')) return 'http(s)';
	return names.join('/');
}

/** Placeholder values a sentence falls back to when an issue carries no param. */
const paramDefaults: Record<string, GuardMessageParams> = {
	'guard.sign_in_code.invalid': { length: String(DEFAULT_SIGN_IN_CODE_OPTIONS.length) },
	'guard.pagination.page_size': { max: String(DEFAULT_PAGINATION_OPTIONS.maxPageSize) },
	'guard.url.invalid': { protocols: protocolLabel(DEFAULT_URL_OPTIONS.protocols) }
};

const registry = new Map<string, GuardMessage>(Object.entries(messages));

const REF_SEPARATOR = '?';

function assertGuardMessage(key: string, entry: unknown): asserts entry is GuardMessage {
	const e = entry as Partial<GuardMessage> | null;
	if (!e || typeof e.en !== 'string' || typeof e['zh-Hant'] !== 'string') {
		throw new TypeError(
			`@dawn-studio/guard: registerMessages: "${key}" needs both an \`en\` and a \`zh-Hant\` sentence.`
		);
	}
}

/**
 * Add message keys to the catalog — an app's own keys, or a new sentence
 * for one of guard's. Registered keys behave exactly like guard's: a
 * schema failing with the key maps to key + sentence, and `localizeError`
 * re-renders it. Registration is global to the process / isolate, so do
 * it once at module load. Both locales are required (no half-translated
 * copy), and a key cannot contain `?` (the message-ref separator).
 */
export function registerMessages(entries: Record<string, GuardMessage>): void {
	for (const [key, entry] of Object.entries(entries)) {
		if (!key || key.includes(REF_SEPARATOR)) {
			throw new TypeError(
				`@dawn-studio/guard: registerMessages: invalid key ${JSON.stringify(key)} (non-empty, no "?").`
			);
		}
		assertGuardMessage(key, entry);
	}
	for (const [key, entry] of Object.entries(entries)) {
		registry.set(key, { en: entry.en, 'zh-Hant': entry['zh-Hant'] });
	}
}

/** True when a key is in the catalog (guard's own or registered). */
export function hasMessage(key: string): boolean {
	return registry.has(key);
}

function render(template: string, params: GuardMessageParams): string {
	return template.replace(/\{([A-Za-z0-9_]+)\}/g, (whole, name: string) =>
		Object.prototype.hasOwnProperty.call(params, name) ? (params[name] as string) : whole
	);
}

/**
 * Look up the sentence for a message key, filling `{name}` placeholders
 * from `params` (then from the key's defaults). Unknown keys fall back to
 * the key itself.
 */
export function messageFor(
	key: string,
	locale: GuardLocale = DEFAULT_GUARD_OPTIONS.locale,
	params?: GuardMessageParams
): string {
	const entry = registry.get(key);
	if (!entry) return key;
	const template = entry[locale] ?? entry.en;
	return render(template, { ...paramDefaults[key], ...params });
}

/** True when a string is one of guard's built-in message keys. */
export function isGuardMessageKey(value: string): value is GuardMessageKey {
	return Object.prototype.hasOwnProperty.call(messages, value);
}

/**
 * Build the message a schema fails with: the bare key, or — when params
 * are given — `key?name=value`, so the params survive the engine and
 * land on the issue. Use it in your own schemas with registered keys:
 *
 *   v.maxLength(280, messageRef('app.post.too_long', { max: '280' }))
 */
export function messageRef(key: string, params?: Record<string, string | number>): string {
	const entries = Object.entries(params ?? {});
	if (entries.length === 0) return key;
	const query = new URLSearchParams(entries.map(([k, v]) => [k, String(v)]));
	return `${key}${REF_SEPARATOR}${query.toString()}`;
}

/** A failure message resolved against the catalog. */
export interface ResolvedMessage {
	messageKey: string;
	message: string;
	params?: GuardMessageParams;
}

/**
 * Resolve an engine failure message (a bare key or a `messageRef`) to
 * key + sentence + params. Returns `undefined` when the message is not
 * a catalog key — i.e. a custom schema's own sentence.
 */
export function resolveMessage(
	raw: string,
	locale: GuardLocale = DEFAULT_GUARD_OPTIONS.locale
): ResolvedMessage | undefined {
	const at = raw.indexOf(REF_SEPARATOR);
	const key = at === -1 ? raw : raw.slice(0, at);
	if (!registry.has(key)) return undefined;
	if (at === -1) return { messageKey: key, message: messageFor(key, locale) };
	const params = Object.fromEntries(new URLSearchParams(raw.slice(at + 1)));
	return { messageKey: key, message: messageFor(key, locale, params), params };
}
