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

export type GuardLocale = 'en' | 'zh-Hant';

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
		en: 'Enter the 6-digit code.',
		'zh-Hant': '請輸入 6 位數字驗證碼。'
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
		en: 'Page size must be a whole number between 1 and 100.',
		'zh-Hant': '每頁數量必須是 1 至 100 之間的整數。'
	},
	'guard.money.invalid': {
		en: 'Enter a valid amount (a non-negative whole number of minor units).',
		'zh-Hant': '請輸入有效金額（非負整數，以最小貨幣單位計）。'
	},
	'guard.url.invalid': {
		en: 'Enter a valid http(s) URL.',
		'zh-Hant': '請輸入有效的 http(s) 網址。'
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

/** Look up the sentence for a message key. Unknown keys fall back to the key itself. */
export function messageFor(key: string, locale: GuardLocale = 'en'): string {
	const entry = (messages as Record<string, GuardMessage>)[key];
	if (!entry) return key;
	return entry[locale] ?? entry.en;
}

/** True when a string is one of the catalog's message keys. */
export function isGuardMessageKey(value: string): value is GuardMessageKey {
	return Object.prototype.hasOwnProperty.call(messages, value);
}
