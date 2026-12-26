# E2E Test Infrastructure & Semantic UI Accessibility Contract (`TEST_INFRA.md`)

- **Project**: Taiwan Credit Card Reward Assistant (刷卡回饋快查 App — Web Preview + Month-End AI Audit Backend + Google AI Studio Android Handoff)
- **Track**: Independent Opaque-Box E2E Testing Track (`e2e/**`)
- **Methodology**: 4-Tier Opaque-Box Playwright Suite (`N = 9` Features `F1–F9`) + Self-Contained Single-File HTML Verification (`dist-single/index.html`)
- **Authoritative Sources**: `/home/antigravity/.agents/teamwork/ORIGINAL_REQUEST.md`, `/home/antigravity/PROJECT.md`, Step 0 Official Bank & Architecture Surveys (`1–4`)

---

## 1. Test Environment & Zero-Download Browser Setup

### 1.1 Pre-Installed Chromium Toolchain
The workspace has Playwright `1.65.2` browsers pre-installed at `/opt/ms-playwright` plus system Google Chrome at `/usr/bin/google-chrome`. **Never download browsers during E2E execution.**

- **Browser Cache**: `PLAYWRIGHT_BROWSERS_PATH=/opt/ms-playwright` (defaulted automatically in `e2e/playwright.config.ts`).
- **Executable Resolution Order**:
  1. `process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` (if set and exists)
  2. `/opt/ms-playwright/chromium-1255/chrome-linux64/chrome` (primary pre-installed Chromium)
  3. `/usr/bin/google-chrome` (system Chrome fallback)
  4. `process.env.CHROME_EXECUTABLE` (if set and exists)
- **Required Launch Args**: `['--no-sandbox']`.
- **Locale & Timezone Pinning**: Every Playwright project pins `locale: 'zh-TW'` and `timezoneId: 'Asia/Taipei'` so `2026 H2` / `2027 H1` dates, Taiwan DGPA holiday checks (`假日刷`), and month-end `22:17 UTC+8` countdowns never drift in non-UTC+8 host containers.

### 1.2 Playwright Projects (`e2e/playwright.config.ts`)
| Project | Viewport | Mobile / Touch | Target Server / URL | Included Specs |
|---|---|---|---|---|
| `mobile-chromium` | `390x844` | `isMobile: true`, `hasTouch: true` | `http://127.0.0.1:4173` (`vite preview`) | `tier1-features.spec.ts`, `tier2-boundaries.spec.ts`, `tier3-cross-feature.spec.ts`, `tier4-scenarios.spec.ts` |
| `desktop-chromium` | `1280x800` | `isMobile: false`, `hasTouch: false` | `http://127.0.0.1:4173` (`vite preview`) | `tier1-features.spec.ts`, `tier2-boundaries.spec.ts`, `tier3-cross-feature.spec.ts`, `tier4-scenarios.spec.ts` |
| `singlefile-chromium` | `390x844` | `isMobile: true`, `hasTouch: true` | `file:///home/antigravity/dist-single/index.html` (all external `http(s)` aborted) | `singlefile.spec.ts` |

### 1.3 Canonical E2E Commands
```bash
# 1. Discover & verify all Playwright specs without running tests
npx playwright test -c e2e/playwright.config.ts --list

# 2. Build both standard preview (dist/) and self-contained single-file HTML (dist-single/index.html)
npm run build && npm run build:single

# 3. Sequential Tier Execution (Final Milestone Gate — stop on first failing tier)
npx playwright test -c e2e/playwright.config.ts e2e/tier1-features.spec.ts
npx playwright test -c e2e/playwright.config.ts e2e/tier2-boundaries.spec.ts
npx playwright test -c e2e/playwright.config.ts e2e/tier3-cross-feature.spec.ts
npx playwright test -c e2e/playwright.config.ts e2e/tier4-scenarios.spec.ts

# 4. Standalone single-file HTML verification (no vite preview server required!)
SINGLEFILE_ONLY=1 npx playwright test -c e2e/playwright.config.ts

# 5. Full combined suite
npx playwright test -c e2e/playwright.config.ts
```

---

## 2. 4-Tier Coverage Architecture & Threshold Matrix (`N = 9` Features)

| Suite File | Tier / Purpose | Minimum Gate | Implemented Target | Feature Coverage |
|---|---|---|---|---|
| `e2e/tier1-features.spec.ts` | Tier 1: Isolated Feature Happy Paths | `>= 45` (`>= 5` per F1–F9) | **50 tests** (`F1:6, F2:6, F3:7, F4:5, F5:5, F6:5, F7:5, F8:5, F9:6`) | All `F1–F9` |
| `e2e/tier2-boundaries.spec.ts` | Tier 2: Official Edge Cases, Boundaries & Error Rejection | `>= 45` (`>= 5` per F1–F9) | **52 tests** (`F1:7, F2:6, F3:7, F4:6, F5:5, F6:5, F7:5, F8:5, F9:6`) | All `F1–F9` |
| `e2e/tier3-cross-feature.spec.ts` | Tier 3: Cross-Feature Pairwise Interactions | `>= 9` | **12 tests** | Settings↔QuickCheck, Shared Cap↔Re-Rank, `AI監控`↔QuickCheck, HSBC Slider↔Foreign, Reload Persistence, JSON Export/Import/Reset, Plan Mode↔Conflicts, Valid OTA↔Cache/Rollback, Global 2027 Toggle↔Compendium, Disable Cards↔All Views, CUBE `固定回饋` Lock-in, U Bear Task Split |
| `e2e/tier4-scenarios.spec.ts` | Tier 4: Real-World Multi-Step Journeys | `>= 5` | **5 journeys** | 1. Tokyo Japan Trip; 2. Paris EU Vacation; 3. Taiwan Everyday Commuter/Family Day; 4. Digital Nomad & Subscription Stack; 5. Annual Insurance, 0% Installment & Android Handoff |
| `e2e/singlefile.spec.ts` | Standalone Self-Contained Artifact Gate | `file://` + 0 network/console errors | **4 tests** | Static zero-CDN hygiene, 5-tab `390x844` zero overflow, live offline query + 2027 flip, offline `AI監控` audit + approve/rollback |

---

## 3. Approved Default Profile (`Q1–Q6`) & Temporal Rules

All E2E tests boot with clean `localStorage` and assert against the user-approved `Q1–Q6` defaults (`ORIGINAL_REQUEST.md` lines 27–33):
- **CUBE (`cathay_cube`)**: `Level 2 (3%)`, `network = 'VISA'` (non-JCB default), `isBirthdayMonth = false`, `hasKidsPlanUnlocked = false`, `lockedToFixedPlan = false`.
- **DAWHO (`sinopac_dawho`)**: `dawhoTier = 'DAWHO'` (`大戶`: `3.5%` dom / `4.5%` foreign, `+2.5%` cap `NT$400/cycle = NT$16,000`; EasyCard auto-load `3%` cap `NT$100`), `hasDawhoTasks = true`.
- **永豐 歐/日/美 幣倍卡 (`sinopac_dual_eur`, `sinopac_dual_jpy`, `sinopac_dual_usd`)**: `hasDualCurrencyTasks = true` (`+4%` Selected Channels, **SHARED** cap `NT$800/billing_cycle = NT$20,000` across all 3 cards), `isDualCurrencyNewApp = false` (when ON: `+2%` Apple/Google Pay **SHARED** cap `NT$200/calendar_month = NT$10,000`).
- **台新 Richart (`taishin_richart`)**: `hasAutoDebitLevel2 = true` (`LEVEL 2`).
- **滙豐 旅人無限 (`hsbc_travel_infinite`)**: `twdPerMile = 0.50` (presets `0.30 / 0.40 / 0.50 / 0.60 / 0.68`).
- **玉山 U Bear (`esun_ubear`)**: `hasEBill = true`, `hasAutoDebit = true` (`1%` base + `+2%` online cap `NT$150/cycle = NT$7,500`, separate per-tx floor truncation; 6 digital subs `10%` cap `NT$100/cycle = NT$1,000` with **HARD CLIFF → `0%`**).
- **Global Defaults**: `planMode = 'optimal_switch'`, `includeFxFeeInNet = true`, top-bar `預覽 2027/1/1 新權益` OFF (current date active `2026 H2`), 5 bottom tabs (`快查 / 權益庫 / AI監控 / 設定 / 匯出`).
- **Taiwan DGPA Holiday Calendar Note**: `2026-12-23` (Wed), `2026-12-28` (Mon), `2026-12-31` (Thu), `2027-01-04` (Mon), and `2027-03-01` (Mon) are non-holiday weekdays; `2026-12-27` (Sun), `2027-01-01` (Fri 元旦), and `2027-02-28` (Sun 228) are DGPA holidays (activating Richart `假日刷 2%`).

---

## 4. Semantic UI Accessibility & Selector Contract (Mandatory for M3–M5 UI Builders)

> **Purpose**: E2E tests are strictly opaque-box (zero imports from `src/`). Implementation milestones **M3, M4, and M5** MUST honor these exact ARIA roles, accessible zh-TW names, `data-testid`s, `data-*` state attributes, and interaction contracts so both real users (screen readers / mobile touch) and E2E tests interact cleanly without brittle CSS selectors.

### 4.1 Canonical Identifiers
- **8 Canonical `cardId`s**:
  `cathay_cube`, `sinopac_dawho`, `sinopac_dual_eur`, `sinopac_dual_jpy`, `sinopac_dual_usd`, `taishin_richart`, `hsbc_travel_infinite`, `esun_ubear`
- **8 Canonical `capGroupId`s** (Cap tracker input unit is strictly **`usedSpendTWD`** = 本期已刷消費金額 NT$):
  1. `sinopac_dual_selected_4pct` — 幣倍卡共用精選通路 +4% (`NT$800` / 帳單週期 = `NT$20,000` 消費)
  2. `sinopac_dual_newapp_mobile_2pct` — 幣倍卡共用新申辦 Apple/Google Pay +2% (`NT$200` / 日曆月 = `NT$10,000` 消費)
  3. `dawho_task_bonus` — DAWHO 任務加碼 (大戶 `NT$400` = `NT$16,000` / 大戶Plus `NT$1,000` = `NT$25,000` / 帳單週期)
  4. `dawho_easycard_autoload` — DAWHO 悠遊卡自動加值 (大戶 `NT$100` = `NT$3,334` / 大戶Plus `NT$500` = `NT$10,000` / 帳單週期)
  5. `ubear_online_150` — U Bear 網購/行動支付 +2% (`NT$150` / 帳單週期 = `NT$7,500` 消費)
  6. `ubear_sub_100` — U Bear 指定數位訂閱 10% (`NT$100` / 帳單週期 = `NT$1,000` 消費，超額 `0%` 硬懸崖)
  7. `cube_designated_monthly_spend` — CUBE 指定消費月累積 (永久額度+50萬；2027/3/1 起 永久額度+20萬 / 日曆月)
  8. `taishin_shared_limit_plus_300k` — Richart 7+1 方案與保費共用上限 (永久額度+30萬 / 帳單週期)

### 4.2 Global Accessibility, Interaction & `dist-single/index.html` Rules
1. **Switch/Toggle Semantics**: Every on/off toggle MUST be `<button type="button" role="switch" aria-checked={bool}>` or `<input type="checkbox">` with accessible label.
2. **Amount Input Unit (`input-amount`)**: Represents **`amountTWD` (約當新台幣金額 NT$)** so setting `select-currency = 'EUR' | 'JPY' | 'USD'` + `input-amount = '10000'` evaluates an exact `NT$10,000` equivalent transaction without FX-rate drift. When free-text in `quick-search-input` includes foreign units (e.g., `"5000 日幣"`), the parser converts to `amountTWD` using transparent reference rates and updates `input-amount`.
3. **Search vs. Manual Override Precedence**: Typing into `quick-search-input` parses recognized tokens (`merchantId`, `category`, amount/currency/payment if present) and updates structured inputs. Subsequent manual edits to `input-amount`, `select-currency`, `select-region`, `select-channel`, `select-payment-method`, `select-installment`, `input-tx-date`, or `toggle-auto-debit-insurance` MUST override that specific field WITHOUT clearing the recognized `merchantId`. Clicking `quick-search-clear` resets search text and `merchantId`.
4. **Zero External CDN Dependencies in `dist-single/index.html`**: `build:single` MUST inline 100% of JS/CSS, use system CJK sans-serif fonts (zero Google Fonts/CDN links), omit root-relative `<link rel="manifest" href="/manifest.webmanifest">` or root-relative `/favicon` links that 404 on `file://`, wrap all `localStorage` access in `try/catch`, and NEVER auto-`fetch('/ota/audit-status.json')` on `file://` mount.
5. **Mobile `390x844` Layout**: Strictly zero horizontal overflow (`document.documentElement.scrollWidth <= window.innerWidth + 1`) across all 5 tabs and open modals; all 5 bottom nav items `>= 44px` tall with concise 1-line labels (`快查 / 權益庫 / AI監控 / 設定 / 匯出`).

### 4.3 Global Shell, Top Header & 5-Tab Bottom Navigation
| Control | Element & ARIA | `data-testid` & State Attributes | Contract |
|---|---|---|---|
| Root Shell | `<div>` | `data-testid="app-shell"`, `data-phone-frame="true"\|"false"`, `data-preview-period="2026_H2"\|"2027_H1"` | Reflects desktop phone frame & active rule period. |
| Active Ruleset Badge | `<span role="status">` | `data-testid="active-ruleset-badge"`, `data-ruleset-source="bundled"\|"candidate_2027h1"\|"ota"\|"custom_import"` | Displays active ruleset version & source (`內建` / `2027 H1` / `OTA`). |
| **預覽 2027/1/1 新權益** Toggle | `<button role="switch" aria-checked={bool} aria-label="預覽 2027/1/1 新權益">` | `data-testid="toggle-preview-2027"` | Default `false` (`2026 H2`). Turning ON switches effective date to `2027-01-01` across Tab 1 & Tab 2; OFF restores current date (`2026-12-23`). |
| Desktop Phone-Frame Toggle | `<button role="switch" aria-checked={bool} aria-label="手機框預覽">` | `data-testid="toggle-phone-frame"` | Visible on desktop (`>= 768px`). Toggles centered mobile frame (`width <= 440px`, `data-phone-frame="true"`). |
| Bottom Nav Bar | `<nav aria-label="主導覽">` | `data-testid="bottom-nav"` | Contains 5 buttons below, each setting `aria-current="page"` when active. |
| 5 Nav Tabs | `<button type="button" aria-label="快查\|權益庫\|AI監控\|設定\|匯出">` | `nav-tab-quick-check`, `nav-tab-wallet-rules`, `nav-tab-ai-monitor` (alert dot inside has `aria-hidden="true"` + `data-testid="ai-monitor-alert-dot"`), `nav-tab-settings`, `nav-tab-export` | Default active: `nav-tab-quick-check`. Views: `view-quick-check`, `view-wallet-rules`, `view-ai-monitor`, `view-settings`, `view-export`. |

### 4.4 Tab 1: `快查` (`view-quick-check`)
| Control | Element & ARIA | `data-testid` & State Attributes | Contract |
|---|---|---|---|
| Smart Search Input | `<input aria-label="快速搜尋通路或消費情境">` | `data-testid="quick-search-input"` | Parses zh-TW/EN free-text & merchant aliases live. |
| Clear Search Button | `<button aria-label="清除搜尋">` | `data-testid="quick-search-clear"` | Clears search text and resets `merchantId`. |
| Parsed Query Summary | `<div role="status">` | `data-testid="parsed-query-summary"` | Displays parsed merchant/category/currency/payment tokens. |
| Optional AI Advisor Trigger | `<button aria-label="AI 智慧解析">` | `data-testid="ai-advisor-btn"`, feedback `data-testid="ai-advisor-feedback"` (`data-advisor-mode="local_fallback"\|"gemini_live"\|"error_fallback"`) | Runs optional Gemini advisor with zero-key / error deterministic local fallback. |
| Scenario Chips | `<div role="group" aria-label="常見消費情境">` | `data-testid="scenario-chips"`, chip `<button aria-pressed={bool}>` IDs: `scenario-chip-cvs_711`, `scenario-chip-pxmart`, `scenario-chip-dining`, `scenario-chip-online_shopping`, `scenario-chip-line_pay`, `scenario-chip-dept_store`, `scenario-chip-thsr`, `scenario-chip-japan_physical`, `scenario-chip-eu_physical`, `scenario-chip-us_physical`, `scenario-chip-airline_travel`, `scenario-chip-digital_sub`, `scenario-chip-insurance`, `scenario-chip-easycard_autoload` | 1-tap presets updating query context & ranking live. |
| Amount Input | `<input type="number" aria-label="消費金額">` | `data-testid="input-amount"` | Amount in TWD (`amountTWD`, default `1000`). Handles `0`, negative, non-numeric, huge inputs without `NaN`/`Infinity`. |
| Currency Select | `<select aria-label="消費幣別">` | `data-testid="select-currency"` | Values: `TWD`, `JPY`, `EUR`, `USD`, `OTHER`. |
| Region Select | `<select aria-label="消費地區">` | `data-testid="select-region"` | Values: `TW`, `JP`, `EU_UK`, `US`, `OTHER_FOREIGN`. |
| Channel Select | `<select aria-label="消費通路型態">` | `data-testid="select-channel"` | Values: `physical`, `online`. |
| Payment Method Select | `<select aria-label="支付方式">` | `data-testid="select-payment-method"` | Exact `PROJECT.md` `PaymentMethod` enum values (`card`, `apple_pay`, `google_pay`, `samsung_pay`, `garmin_pay`, `line_pay`, `jkopay`, `taishin_pay`, `taishin_pay_twqr`, `taishin_pay_plus`, `pxpay_plus`, `pxpay`, `open_wallet`, `my_famipay`, `hi_pay`, `esun_wallet_twqr`, `easy_wallet`, `icash_pay`, `plus_pay`, `skm_pay`, `easycard_autoload`, `other_wallet`). |
| Category Select | `<select aria-label="消費類別">` | `data-testid="select-category"` | General & specialized categories. |
| Installment Select | `<select aria-label="分期方式">` | `data-testid="select-installment"` | Values: `none`, `merchant_0pct`, `bank_0pct`, `bank_interest`. |
| Transaction Date Input | `<input type="date" aria-label="消費日期">` | `data-testid="input-tx-date"` | ISO `YYYY-MM-DD`; synced with `toggle-preview-2027` (`2027-01-01` when ON). |
| Auto-Debit Insurance Toggle | `<button role="switch" aria-checked={bool} aria-label="保費自動代扣">` | `data-testid="toggle-auto-debit-insurance"` | Distinguishes Richart `保費免切換 1.3%` (auto-debit) vs `假日刷 2.0%` (manual/online on DGPA holiday). |
| Collapsible Advanced Filters (if collapsed on mobile) | `<button aria-expanded={bool}>` + `<div>` | `data-testid="toggle-advanced-filters"` / `data-testid="advanced-filters-panel"` | If Region/Channel/Installment/Date/AutoDebit are inside a collapsible panel, clicking `toggle-advanced-filters` reveals them cleanly. |
| Plan Mode Buttons | `<button aria-pressed={bool}>` | `data-testid="plan-mode-optimal"` (`顯示最佳可切換方案`), `data-testid="plan-mode-current"` (`依目前設定方案`) | Switches `profile.planMode`. |
| FX Fee Toggle | `<button role="switch" aria-checked={bool} aria-label="淨回饋扣除國外交易手續費">` | `data-testid="toggle-include-fx-fee"` | Default `true`. |
| Ranked Card List | `<div role="list" aria-label="信用卡回饋排行">` | `data-testid="recommendation-list"` | Renders enabled cards sorted by rank (`1..8`). |
| Card Result Item | `<article role="listitem">` | `data-testid="card-result-${cardId}"`, `data-card-id="${cardId}"`, `data-rank="${1..8}"`, `data-eligible="true"\|"false"`, `data-gross-reward-twd="${number}"`, `data-fx-fee-twd="${number}"`, `data-net-reward-twd="${number}"`, `data-net-rate="${number}"` | Displays exact numeric `data-*` values (in TWD and percentage, e.g. `4.5` for `4.5%`) alongside human-readable zh-TW children: `card-net-reward-${cardId}`, `card-net-rate-${cardId}`, `card-gross-breakdown-${cardId}`, `card-plan-badge-${cardId}` (`data-requires-switch="true"\|"false"`), `card-currency-match-${cardId}`, `card-cap-impact-${cardId}` (`data-cap-group-id`, `data-hard-cliff="true"\|"false"`), `card-exclusion-${cardId}`, `card-warnings-${cardId}`, `card-formula-toggle-${cardId}` + `card-formula-detail-${cardId}`. |
| Empty / Invalid Wallet State | `<div role="status">` | `data-testid="query-empty-state"` | Shown cleanly when 0 cards enabled or invalid/zero state; includes shortcut button to `設定` when 0 cards enabled. |

### 4.5 Tab 2: `權益庫` (`view-wallet-rules`)
| Control | Element & ARIA | `data-testid` & State Attributes | Contract |
|---|---|---|---|
| Search Input | `<input aria-label="搜尋卡片或通路權益">` | `data-testid="rules-search-input"` | Filters compendium by card name, bank, plan, or keyword (e.g. `哩程`). |
| Bank Filter Chips | `<button aria-pressed={bool}>` | `rules-filter-all`, `rules-filter-bank-cathay`, `rules-filter-bank-sinopac`, `rules-filter-bank-taishin`, `rules-filter-bank-hsbc`, `rules-filter-bank-esun` | Filters by bank issuer. |
| Currency / Type Filter Chips | `<button aria-pressed={bool}>` | `rules-filter-currency-all`, `rules-filter-currency-cash`, `rules-filter-currency-points`, `rules-filter-currency-miles`, `rules-filter-currency-fx` | Filters by reward currency type. |
| Card List & Empty State | `<div role="list">` / `<div role="status">` | `data-testid="rules-card-list"`, `data-testid="rules-empty-state"`, `data-testid="rules-clear-filters"` | Lists matching cards (8 by default); empty state offers 1-click clear. |
| Compendium Card Item | `<article>` | `data-testid="rules-card-${cardId}"`, `data-card-id="${cardId}"`, `data-enabled="true"\|"false"`, `data-testid="rules-card-period-${cardId}"`, `data-testid="rules-card-diff-badge-${cardId}"`, open button `data-testid="rules-card-open-${cardId}"` | Shows bank, reward currency, period, enabled state, and opens `CardDetailModal`. |
| Card Detail Modal | `<div role="dialog" aria-modal="true">` | `data-testid="card-detail-modal"`, `data-card-id="${cardId}"`, sections `card-detail-plans`, `card-detail-caps`, `card-detail-exclusions`, `card-detail-sources` (containing `<a href="https://..." target="_blank" rel="noopener noreferrer">`), close `data-testid="card-detail-close"` | Dismissible via close button AND `Escape` key. Reflects active `2026 H2` / `2027 H1` period and diff highlights. |

### 4.6 Tab 3: `AI監控` (`view-ai-monitor`)
| Control | Element & ARIA | `data-testid` & State Attributes | Contract |
|---|---|---|---|
| Schedule & Status Header | `<section>` | `monitor-status-card`, `monitor-next-schedule` (shows next month-end `Asia/Taipei` date + `22:17 UTC+8`), `monitor-active-version`, `monitor-backend-badge` (`GitHub Actions`, `Helium → Neon`, `$0`) | Deterministic Asia/Taipei month-end schedule. |
| Remote OTA Controls | `<button>` / `<div role="status">` / `<input>` | `btn-check-ota` (`檢查遠端 OTA 規則更新`), `ota-sync-status` (`data-ota-state="idle"\|"checking"\|"up_to_date"\|"updated"\|"offline"\|"error"`), optional `toggle-ota-settings` + `input-ota-url` (defaults to `./ota/audit-status.json`), `btn-restore-bundled-rules` (`還原內建驗證規則`) | Verifies `schemaVersion === 1`, SHA-256, Zod, and 8-card domain invariants before atomic cache swap; never corrupts bundled rules on failure. |
| 8-Card / 16-Source Registry | `<section>` | `monitor-source-registry`, per-card expiry row `data-testid="expiry-card-${cardId}"` (`data-card-id`, `data-expiry-level="critical"\|"warning"\|"ok"`), 16 official source links `data-testid="source-link-${sourceId}"` (`<a href="https://..." rel="noopener noreferrer">`) | Covers all 5 banks / 8 cards / 16 official URLs & real expiry countdowns. |
| Visual `2026 H2 → 2027 H1` Diff | `<section>` | `monitor-diff-section`, severity chips `diff-filter-all`, `diff-filter-breaking`, `diff-filter-merchant_change`, `diff-filter-cap_change`, `diff-filter-expiry_approaching`, `diff-filter-no_change`, list `diff-card-list`, items `data-testid="diff-item-${id}"` (`data-card-id`, `data-severity`), gate checkmarks `monitor-gate-badges` | Displays real official diffs with Before/After summaries, quotes & citations. |
| Approve / Rollback Controls | `<button>` / `<div role="status">` | `btn-approve-2027h1` (`核可並套用 2027 H1`), `btn-rollback-2026h2` (`退回／還原現行 2026 H2`), `diff-approval-status` (`data-applied-snapshot="2026_H2"\|"2027_H1"`) | Immediately switches active evaluation across the entire app (incl. Tab 1 `快查`). |
| Manual Audit & Optional BYOK Diff | `<section>` | `monitor-manual-audit`, `btn-run-manual-audit` (`立即執行 AI 權益比對`), `manual-audit-result` (`role="status"`), optional `input-notice-text`, `select-audit-model`, `btn-analyze-notice` | Default offline deterministic mode runs `ruleDiffer` + Zod + 8-card invariants with zero API key and zero network calls. |

### 4.7 Tab 4: `設定` (`view-settings`)
| Control | Element & ARIA | `data-testid` & State Attributes | Contract |
|---|---|---|---|
| 8 Card Wallet Toggles | `<button role="switch" aria-checked={bool}>` | `data-testid="toggle-card-${cardId}"` (`data-card-id`) | All 8 default `true`; persisted in `localStorage`. |
| CUBE Settings | `<select>` / `role="switch"` / `<input type="number">` | `setting-cube-level` (`"1"\|"2"\|"3"`), `setting-cube-active-plan` (visible `<option>` text contains exact Chinese plan names: `玩數位`, `樂饗購`, `趣旅行`, `集精選`, `台塑家`, `全支付`, `固定回饋`, `慶生月`, `童樂匯`), `setting-cube-birthday`, `setting-cube-kids`, `setting-cube-fixed-lock`, `setting-cube-credit-limit` | Persisted in `localStorage`. |
| SinoPac Settings | `<select>` / `role="switch"` | `setting-dawho-tier` (`DADA` / `DAWHO` / `DAWHO_PLUS`), `setting-dawho-tasks`, `setting-dual-tasks`, `setting-dual-newapp` | Persisted in `localStorage`. |
| Taishin Richart Settings | `role="switch"` / `<select>` / `<input type="number">` | `setting-taishin-level2`, `setting-taishin-active-plan` (visible `<option>` text contains exact Chinese plan names: `Chill刷`, `Pay著刷`, `天天刷`, `大筆刷`, `好饗刷`, `數趣刷`, `玩旅刷`, `假日刷`), `setting-taishin-credit-limit` | Persisted in `localStorage`. |
| HSBC Mile Valuation | `<input type="range"\|"number">` + preset `<button>`s | `setting-hsbc-mile-value` (`0.30–0.70`, default `0.50`), presets `setting-hsbc-preset-030`, `setting-hsbc-preset-040`, `setting-hsbc-preset-050`, `setting-hsbc-preset-060`, `setting-hsbc-preset-068` | Updates HSBC TWD rates live across app. |
| E.SUN U Bear Settings | `role="switch"` | `setting-ubear-ebill`, `setting-ubear-autodebit` | Both default `true`. |
| Monthly / Cycle Cap Tracker | `<div>`, `<input type="number" min="0">`, `<div role="progressbar">` | For ALL 8 canonical `capGroupId`s: `cap-row-${capGroupId}`, `cap-input-${capGroupId}` (**unit: `usedSpendTWD` NT$**), `cap-progress-${capGroupId}` (`aria-valuenow`, `aria-valuemax`); plus `btn-reset-all-caps` | Live clipping & shared cross-card cap spillover; persisted in `localStorage`. |
| Validated JSON I/O & Reset | `<button>`, `<input type="file">`, `<textarea>`, `<div role="status"\|"alert">` | `btn-settings-export-json`, `input-import-rules-file`, `input-import-rules-text`, `btn-import-rules-apply`, `import-rules-feedback` (`data-import-state="idle"\|"success"\|"error"`), `btn-reset-defaults` | Validates imported JSON via Zod + 8-card domain invariants; rejects invalid payloads without mutating active rules. |

### 4.8 Tab 5: `匯出` (`view-export`)
| Control | Element & ARIA | `data-testid` & State Attributes | Contract |
|---|---|---|---|
| Download Rules JSON | `<button>` | `data-testid="btn-download-rules-json"` | Downloads valid `cards-rules.v1.json` (8 canonical cards). |
| Download JSON Schema | `<button>` | `data-testid="btn-download-schema-json"` | Downloads valid JSON Schema 2020-12 `cards-rules.schema.json` (`$schema`). |
| Copy Android Prompt & Preview | `<button>`, `<div role="status">`, `<pre>\|<textarea>` | `btn-copy-android-prompt`, `copy-prompt-feedback`, `android-prompt-preview` | Contains `Kotlin`, `Jetpack Compose`, all 8 cards, and `OtaRuleRepository` static OTA contract. Gracefully falls back when Clipboard API is denied. |
| Workflow Guide | `<section>` | `data-testid="export-workflow-guide"` | Documents AI Studio Web GitHub Sync, Native Android Build Mode & WebUSB APK install. |
| Optional Gemini Config | `<input type="password">`, `<select>`, `<span role="status">` | `input-gemini-api-key`, `select-gemini-model` (`gemini-helium` / `gemini-4-neon`), `gemini-status-badge` | Zero-key local fallback when blank; model selection persisted in `localStorage`. |
