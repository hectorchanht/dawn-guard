# @dawn-studio/guard

**[繁體中文](README.md) | [English](README.en.md)**

**Dawn Studio 的資料安全層**：每個 Dawn app 的輸入及輸出資料驗證，都收在同一個由 Dawn 擁有的介面之後，令整個 fleet 處處以相同方式守護 trust boundary。

引擎是 [Valibot](https://valibot.dev)（真正的 dependency）。本 package 刻意**不**鏡像 Valibot 的 schema API；app 直接撰寫普通的 Valibot schema。Guard 的價值在於引擎周邊的一切：

- **預製 schema**，涵蓋 Dawn 常用的資料形狀（`./schemas`）：電郵、6 位數字登入碼、locale tag、分頁參數、金額、URL、slug、IANA 時區、日期範圍；每個均有測試，驗證失敗時均附穩定的雙語（English + 繁中）message key。
- **單一錯誤合約**：每個 helper 回傳 `{ ok: true, data }` 或 `{ ok: false, error: { code: 'validation_failed', issues: [{ path, message, messageKey }] } }`。任何 app 都無須再自創驗證失敗的格式。
- **標準 400**：`./http` 把失敗轉為每個 Dawn API 都會回傳的同一 JSON body，並為兩條 server lane（Workers/Pages 及 Next route handler）驗證 request body。
- **superforms preset**（`./superforms`）：為 SvelteKit lane 把 sveltekit-superforms 接上 Valibot，沿用同一錯誤合約。
- **重新匯出 Standard Schema 類型**，app 不必只為類型而把 `valibot` 列為直接 dependency。

由於 app import 的是 guard，而非引擎的結果格式，更換引擎（今日 Zod，明日另一個）只需改動一處，與 `@dawn-studio/astryx-theme` 的 singleton-intake 模式相同。

---

## 快速開始：Workers / Pages

```ts
import { guardBody } from '@dawn-studio/guard/http';
import { emailSchema } from '@dawn-studio/guard/schemas';
import * as v from 'valibot'; // or compose guard schemas only

const subscribeSchema = v.object({ email: emailSchema });

export async function onRequestPost({ request }: { request: Request }) {
  const guarded = await guardBody(request, subscribeSchema);
  if (!guarded.ok) return guarded.response; // the standard 400, ready to return
  // guarded.data.email is typed, trimmed, lowercased
}
```

格式錯誤的 JSON 屬於驗證失敗（`guard.body.invalid_json`），絕不會是 500。

## 快速開始：Next route handler

```ts
import { withGuard } from '@dawn-studio/guard/http';
import { moneyAmountSchema } from '@dawn-studio/guard/schemas';
import * as v from 'valibot';

const chargeSchema = v.object({ amount: moneyAmountSchema });

export const POST = withGuard(chargeSchema, async (data, request) => {
  // data.amount is a non-negative minor-unit integer — guaranteed.
  return Response.json({ ok: true });
});
// A bad body short-circuits to the standard 400; the handler never runs.
```

## 快速開始：SvelteKit（superforms）

```ts
// +page.server.ts — requires the optional peer `sveltekit-superforms`
import { validateForm } from '@dawn-studio/guard/superforms';
import { emailSchema, signInCodeSchema } from '@dawn-studio/guard/schemas';
import { fail } from '@sveltejs/kit';
import * as v from 'valibot';

const signInSchema = v.object({ email: emailSchema, code: signInCodeSchema });

export const actions = {
  default: async ({ request }) => {
    const result = await validateForm(await request.formData(), signInSchema);
    if (!result.ok) return fail(400, { form: result.form });
    // result.error (on failure) is the same GuardError the APIs return.
  }
};
```

亦可直接把 adapter 交給 superforms：`superValidate(data, guardAdapter(mySchema))`。

## 錯誤合約

```ts
import { safeParse } from '@dawn-studio/guard';

const result = safeParse(emailSchema, input);
// { ok: true, data: 'user@example.com' }
// { ok: false, error: {
//     code: 'validation_failed',
//     issues: [{ path: '', message: 'Enter a valid email address.',
//                messageKey: 'guard.email.invalid' }] } }
```

- `safeParse(schema, data)`：同步；`parseOrError`：支援 async 的對應版本。
- `assertValid(schema, data)`：回傳資料，或拋出 `GuardValidationError`（帶有相同的 `GuardError`）。
- `localizeError(error, 'zh-Hant')`：按 message key 重新產生由 key 而來的 issue 句子；自訂句子原樣通過。
- helper 接受**任何 Standard Schema**，不限 Valibot schema；Valibot 是 guard 隨附並測試的引擎，並非綁定。

## Schema（`@dawn-studio/guard/schemas`）

| Schema | 形狀 |
| --- | --- |
| `emailSchema` | 電郵，去除首尾空白並轉為小寫 |
| `signInCodeSchema` | 剛好 6 位數字（保留開首的零）；其他長度用 `createSignInCodeSchema` |
| `localeTagSchema` | BCP 47 tag，Intl 標準形式（`en`、`zh-Hant`……） |
| `paginationParamsSchema` | `{ page ≥ 1 = 1, pageSize 1–100 = 20 }`，數字字串會自動轉換 |
| `moneyAmountSchema` | 非負 safe integer，以**最小貨幣單位**計；刻意拒絕字串 |
| `urlSchema` | 只限 http(s) |
| `slugSchema` | 小寫字母／數字／單一連字號，≤ 64 字元 |
| `timezoneSchema` | IANA 名稱，以 Intl 驗證 |
| `dateRangeSchema` | `{ from, to }` ISO 日期，`from ≤ to` |

所有訊息都在同一個雙語 catalog（`messages` / `messageFor(key, locale)`），以 `guard.*` 為 key；文案只需在中央修正一次。

每個可設定的 schema 亦有 factory（見「選項」）：`createSignInCodeSchema`、`createPaginationSchema`、`createSlugSchema`、`createUrlSchema`。上述預製常數，就是以預設值呼叫這些 factory 的結果。

---

## 選項（Options）

所有選項都是附加的：不填即得到上述行為。每個預設值都在一個 frozen 並已匯出的 `DEFAULT_*` object 之內，程式碼本身亦讀取它；import 它即可讀取或展開預設值：

```ts
import { DEFAULT_PAGINATION_OPTIONS } from '@dawn-studio/guard';
import { createPaginationSchema, createSignInCodeSchema } from '@dawn-studio/guard/schemas';

const listSchema = createPaginationSchema({ ...DEFAULT_PAGINATION_OPTIONS, maxPageSize: 50 });
const codeSchema = createSignInCodeSchema({ length: auth.codeLength }); // keep in step with @dawn-studio/auth
```

不當的選項（3 位數字的登入碼、低於預設大小的每頁上限、200 的 status）會在建立 schema 或 route 時拋出 `RangeError`，絕不會靜靜產生錯誤的 guard。

### Helper：`DEFAULT_GUARD_OPTIONS`（`GuardOptions`）

`safeParse`、`parseOrError`、`assertValid` 的第三個參數；`validateForm` / `formErrorsToGuardError`（superforms）亦接受。

| Key | 預設值 | 原因 |
| --- | --- | --- |
| `locale` | `'en'` | 每個 issue 的 `message` 所用語言。API 回應預設維持英文，由 client 按 `messageKey` 重新本地化；以繁中為先的 app 可直接輸出 `'zh-Hant'`。須為 `GUARD_LOCALES` 之一。 |

### HTTP lane：`DEFAULT_GUARD_HTTP_OPTIONS`（`GuardHttpOptions`）

`guardBody` 及 `parseJsonBody`（只限 locale）的第三個參數，亦為 `withGuard` 的第三個參數。`validationErrorResponse(error, headers, { status })`。

| Key | 預設值 | 原因 |
| --- | --- | --- |
| `locale` | `'en'` | 同上，用於失敗回應的 body（包括格式錯誤的 JSON）。 |
| `status` | `400` | fleet 的標準 status。若 app 的 API 合約訂明 422，在此設定即可，無須重建回應；必須為 400–599。 |
| `headers` | 無 | 失敗回應的額外 header（例如 CORS），因此永遠無須重建回應。 |

### `createSignInCodeSchema`：`DEFAULT_SIGN_IN_CODE_OPTIONS`

| Key | 預設值 | 原因 |
| --- | --- | --- |
| `length` | `6` | 登入碼的位數。@dawn-studio/auth 容許 app 把 `codeLength` 設為 4–9；guard 必須接受相同的登入碼，故採用同一範圍（`SIGN_IN_CODE_LENGTH_RANGE`）。訊息會寫明長度（"Enter the 4-digit code."）。 |

### `createPaginationSchema`：`DEFAULT_PAGINATION_OPTIONS`

| Key | 預設值 | 原因 |
| --- | --- | --- |
| `defaultPage` | `1` | query 沒有 `page` 時的頁碼。 |
| `defaultPageSize` | `20` | query 沒有 `pageSize` 時的大小；必須 ≤ `maxPageSize`。 |
| `maxPageSize` | `100` | 上限，避免單一請求拉取無止境的清單。匯出時可調高，row 較重時可調低；訊息會寫明上限。 |

### `createSlugSchema`：`DEFAULT_SLUG_OPTIONS`

| Key | 預設值 | 原因 |
| --- | --- | --- |
| `maxLength` | `64` | slug 的最大長度。足以放入 URL segment 及 DB key；以標題作 slug 時或需更長。 |

### `createUrlSchema`：`DEFAULT_URL_OPTIONS`

| Key | 預設值 | 原因 |
| --- | --- | --- |
| `protocols` | `['http:', 'https:']` | 接受的 scheme（每個之後必須為 `//`）。預設封鎖 `javascript:`/`data:`；app 可收窄至 `['https:']`，或加入例如 `'wss:'`。訊息會寫明 scheme。 |

### 訊息 catalog：`registerMessages`

| 呼叫 | 原因 |
| --- | --- |
| `registerMessages({ 'app.post.too_long': { en, 'zh-Hant' } })` | 加入 app 自己的 key（或取代 guard 的文案），令自訂 schema 享有與 guard 相同的 key + 雙語句子 + `localizeError`。兩個 locale 均為必填。對整個 process/isolate 全域生效：在 module 載入時註冊一次。 |
| `messageRef(key, params)` | 句子含 `{placeholders}` 時，交給 Valibot action 的訊息：`v.maxLength(280, messageRef('app.post.too_long', { max: 280 }))`。參數以 `params` 隨 issue 傳遞，因此可準確地重新本地化。 |

`GuardIssue.params` 只在句子以非預設值產生時出現，因此預設的失敗 body 不變。

---

## 設計決定（2026-11-29，改動前必讀）

**薄 wrapper，引擎作為 dependency。** 被否決的方案是重新實作或 1:1 鏡像 Valibot 的 schema API；那會把一個快速演進的 API 凍結成次等副本，並在 Valibot 推出新功能的一刻損壞。因此：Valibot 是真正的 dependency，app 撰寫 Valibot schema，而 guard 只擁有真正屬於 Dawn 的部分，即常用 schema、錯誤合約、HTTP 格式及表單 preset。

**驗證經由 `~standard.validate`，而非 Valibot 自己的結果類型。** helper 接受任何 Standard Schema，並把其 issue 轉換為 fleet 合約。正因如此，引擎可在一處更換：除了 schema 本身確實是 Valibot schema 之處，guard 的公開介面從不提及 Valibot 類型。

**類型錯誤 = 與格式錯誤相同的訊息。** 每個預製 schema 的基本類型檢查都帶有該 schema 的 message key，因此以 `123456`（number）作登入碼時，失敗訊息是 "Enter the 6-digit code"，而非籠統的類型錯誤。不論 client 傳來甚麼，每種形狀只有一句訊息。

**金額是以最小貨幣單位計的 number，絕不是字串。** 字串金額遲早會被兩個層以不同方式重新解析；schema 在邊界即予拒絕。

**superforms subpath 從 `sveltekit-superforms/server` import。** 該 package 的 root entry 會帶入 client 除錯元件（`SuperDebug.svelte`），非 Svelte 環境無法載入；而 server entry 本來就是 action 的正規 import。它唯一一個 `$app/server` side-effect import，在 SvelteKit app 內可原生解析（本 repo 的測試以 stub 代替，見 `vitest.config.ts`）。

## 測試

`npm test`：Vitest。測試涵蓋每個預製 schema（接受 + 拒絕路徑、逐欄位的 message key）、錯誤合約（格式、巢狀 dot path、async schema、本地化）、HTTP helper（包括逐字斷言標準 400 body，以及格式錯誤 JSON 的處理）、以真正的 `superValidate` 測試 superforms preset，以及 `test/config-surface.test.ts` 內的每個選項（每個預設值、每個非預設值、每個會拋出錯誤的不當值）。

`npm run check:config-surface`：conv-458 發佈守衛（在 `prepublishOnly` 執行）；若有 `DEFAULT_*` 的 key 未列於「選項」，即告失敗。

## 授權條款

Apache-2.0。Valibot 以 MIT 授權，並維持為一般 dependency；此處沒有 vendor 它的任何內容。
