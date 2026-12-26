# Project: Taiwan Credit Card Reward Assistant (刷卡回饋快查 App — Web Preview + Month-End AI Audit Backend + Google AI Studio Android Handoff)

- **Status**: `IN_PROGRESS — PHASE 1 IMPLEMENTATION (Plan v2 Approved 2026-12-23T08:40Z)`
- **Survey Date**: `2026-12-23` (Updated with Month-End AI Benefit Diffing Backend & OTA Sync Architecture)
- **Original Request**: `/home/antigravity/.agents/teamwork/ORIGINAL_REQUEST.md`
- **Confirmed User Preferences (`Q1–Q6` Approved `2026-12-23T08:39:55Z`)**:
  - **Q1 Defaults**: CUBE `Level 2 (3%)`, non-birthday, unlocked from `固定回饋`; DAWHO `大戶 (3.5%/4.5%)` tasks met; 永豐 EUR/JPY/USD 幣倍卡 `+4%` tasks met, New-App `+2%` OFF; 台新 Richart `LEVEL 2` (auto-debit on); 玉山 U Bear e-bill + auto-debit (both ON → 1% base + 2% online); 滙豐旅人無限 `NT$0.50/mile`.
  - **Q2 Period Toggle**: Default to current date active rules, with prominent top-bar 1-tap toggle **"預覽 2027/1/1 新權益"**.
  - **Q3 Delivery & Build Targets**:
    - **NO proactive `git push` / `gh repo create` and NO `gcloud run deploy`!**
    - MUST support BOTH standard Vite `npm run build` → `dist/` (for Google AI Studio Web Build / GitHub Pages) AND self-contained single-file HTML `npm run build:single` → `dist-single/index.html` (via `vite-plugin-singlefile`, 100% inline JS/CSS, zero external CDN fonts/scripts, verified interactive in headless browser so Sentinel can present it directly as an interactive Artifact!).
  - **Q4 Backend**: Option A (GitHub Actions month-end `22:17 UTC+8` schedule + GitHub Pages static OTA).
  - **Q5 Governance**: Mode 1 default (Human-in-the-loop PR; retain `AUDIT_GOVERNANCE_MODE=auto_non_breaking` flag).
  - **Q6 UI & Models**: Dedicated 5-tab Material 3 bottom nav (`快查 / 權益庫 / AI監控 / 設定 / 匯出`); Stage 2 auto-fallback to `gemini-helium (high thinking)` on Free Gemini API keys.
- **Survey Evidence**:
  - Group A Cards (CUBE, DAWHO, 幣倍 EUR/JPY/USD): `/home/antigravity/.agents/teamwork/teamwork_preview_spec_miner_survey_1/handoff.md`
  - Group B Cards (台新Richart, 滙豐旅人無限, 玉山UBear): `/home/antigravity/.agents/teamwork/teamwork_preview_spec_miner_survey_2/handoff.md`
  - Workspace, Toolchain, Web Preview & AI Studio/Android Architecture: `/home/antigravity/.agents/teamwork/teamwork_preview_explorer_survey_3/handoff.md`
  - Month-End AI Benefit Diffing Backend, Starter Tier Limits & OTA Sync: `/home/antigravity/.agents/teamwork/teamwork_preview_explorer_survey_4_audit_backend/handoff.md`

---

## Architecture

### Two-Phase Product Strategy + Continuous Data Freshness Backend
1. **Phase 1 (Current Target — Pending `/plan` Approval)**: Build an **offline-first, mobile-first Material 3 Web Preview App** (`React 19 + TypeScript + Vite 8 + Tailwind CSS v4`) backed by a **canonical, versioned JSON ruleset (`src/data/cards.json`) + JSON Schema (`src/data/cards.schema.json`)**, an **official 16-entry bank source registry (`src/data/sources.json`)**, a **100% pure deterministic TypeScript reward engine (`src/engine/`)**, an **automated month-end AI benefit diffing backend (`scripts/monthly-rule-audit/` + `.github/workflows/`)**, a **static OTA sync & offline fallback client (`src/services/otaSync.ts`)**, an interactive **`AI監控` (`RuleMonitorView.tsx`)** monitoring & diff-review UI, optional `@google/genai` (`gemini-helium` / `gemini-4-neon`) advisor, and a **Google AI Studio & Android Handoff Center**.
2. **Phase 2 (Post Web Preview Approval)**: Transition into **Google AI Studio Native Android Build Mode** (client-side Kotlin + Jetpack Compose Material 3 + cloud Pixel emulator + WebUSB one-click APK install) using exported `cards-rules.v1.json`, `cards-rules.schema.json`, `AI_STUDIO_ANDROID_PROMPT.md` (embedding the `OtaRuleRepository.kt` static OTA pull/SHA-256/DataStore cache contract so the pure client-side APK receives monthly rule updates **without reinstalling the APK**!), with GitHub Sync for AI Studio Web Build Mode and Capacitor / local Gradle Android SDK 35 as zero-rewrite fallback.

### Module Boundaries & Data Flow
```
[Monthly Automated AI Backend — Option A Default: GitHub Actions (17 14 28-31 * * UTC + TZ=Asia/Taipei tomorrow==01 guard)]
   ├── Step 0: Resilient GET Fetcher + Content-Type & HTTP/1.1 + Playwright fallback + SHA-256 pre-filter (src/data/sources.json)
   ├── Step 1: Stage 1 Multimodal Extraction — `gemini-helium` (AEM JSON / HTML / SinoPac PNG / HSBC PDF + verbatim quotes)
   ├── Step 2: Stage 2 Semantic Diff & Candidate Patch — `gemini-4-neon` (auto-fallback `gemini-helium` high thinking on Free keys)
   ├── Step 3: 4-Layer Anti-Hallucination Gate (JSON Schema + Zod → Domain Invariants & Blast-Radius → `vitest run` → Governance)
   └── Step 4: Mode 1 Default = GitHub PR + Diff Summary + Human Merge (Mode 2 Optional = gated non-breaking auto-publish)
                 │ (on merge / publish)
                 ▼
       [GitHub Pages Static OTA Endpoint (`public/ota/audit-status.json` + `cards-rules.v1.json`, CORS *, ETag, max-age=600)]
                 │ (HTTPS ETag check + SHA-256 + schemaVersion + Zod/kotlinx.serialization + atomic cache + bundled fallback)
                 ▼
[Client App (Web Preview & Phase 2 Android APK)]
   ├── User Query (Merchant / Category / Free-Text / Amount / Currency / Payment / Date / Installment)
   │      ▼
   │   [src/engine/queryParser.ts] ──(optional BYOK/proxy)──► [src/services/geminiAdvisor.ts (@google/genai)]
   │      ▼
   │   [src/engine/matcher.ts] ◄── [Active Ruleset (OTA Cached or Bundled src/data/cards.json) + merchants.json + validator.ts]
   │      ▼
   │   [src/engine/calculator.ts] ◄── [src/state/walletStore.ts (UserProfile + Shared Cap Usage Ledger)]
   │      ▼
   │   [src/engine/recommender.ts] ──► [QuickCheckView / WalletRulesView / SettingsProfileView]
   └── [src/engine/ruleDiffer.ts + src/services/otaSync.ts] ──► [RuleMonitorView (Tab 3: AI監控) + AIStudioExportView]
```

### Backend Hosting & Scheduling Comparison (Factually Verified `2026-12-23`)
| Option | Infra Billing | Exact Month-End Schedule (`UTC+8`) | OTA Hosting & CORS | Governance & Trade-offs |
|---|---|---|---|---|
| **Option A (Recommended Default): GitHub Actions + GitHub Pages** | **`$0/mo`, zero credit card** (public repo — `cards.json` contains strictly public bank terms, zero PII/secrets) | `cron: '17 14 28-31 * *'` (`22:17 UTC+8`, avoids `:00` queue drop w/ 103-min pre-midnight buffer) + `TZ=Asia/Taipei date -d "+1 day" +%d == "01"` guard + `workflow_dispatch`; monthly `[skip ci]` `audit-status.json` prevents 60-day inactivity auto-disable | **GitHub Pages** (`application/json`, `Access-Control-Allow-Origin: *`, `ETag`, `max-age=600`); fallback `raw.githubusercontent.com` (`text/plain`, CORS `*`, `max-age=300`). *Do NOT use GitHub Releases for Web fetch (302 lacks CORS).* | Native PR inline JSON diff, CI test status, 1-click Merge & Git Tag rollback; works seamlessly even if Web Preview is hosted on free Starter Tier Cloud Run! |
| **Option B (Optional): GCP Cloud Run + Cloud Scheduler + Firestore + Secret Manager** | **Blocked on free Starter Tier** — Cloud Scheduler (`gcp.restrictServiceUsage`), Secret Manager (`--set-secrets`, plaintext env fallback forbidden), and Cloud Run Jobs (`custom.disallowCloudRunJobs`) all require upgrading to a **standard billed GCP project** (once linked, 1x/mo fits Always Free quotas) | Cloud Scheduler `17 22 28-31 * *` (`Asia/Taipei`) + next-day=`01` guard | Cloud Run JSON endpoint or Firestore SDK (heavier for pure client-side AI Studio Android app) | Requires attaching Cloud Billing Account, managing IAM service accounts, and building custom review UI or still opening GitHub PRs |

### Strict Dependency Direction
- `src/types/` (`card.ts`, `audit.ts`) → zero runtime dependencies (pure TS interfaces).
- `src/data/` (`cards.json`, `cards.schema.json`, `merchants.json`, `sources.json`, `validator.ts`) → `src/types/` + `zod` only (portable 1:1 to Kotlin `@Serializable` data classes).
- `src/engine/` (`matcher.ts`, `calculator.ts`, `recommender.ts`, `queryParser.ts`, `ruleDiffer.ts`) → `src/types/` + `src/data/` only (**100% pure, deterministic, framework-agnostic**).
- `src/state/` (`walletStore.ts`) → `src/types/` + `src/data/` (`localStorage` persistence + OTA override cache with safe bundled fallback).
- `src/services/` (`geminiAdvisor.ts`, `otaSync.ts`) → `src/types/`, `src/data/`, `src/engine/`, `@google/genai` (all network/AI calls isolated; zero-key/offline graceful fallback).
- `scripts/monthly-rule-audit/` → Node CLI backend reusing `src/data/validator.ts` & shared domain invariants (`invariants.ts`); never bundled into browser output.
- `src/components/` & `src/App.tsx` → presentation & interaction only; zero inline reward math.

---

## Verified 8-Card Ruleset Summary (Live Official Specs, 2026-12-23)

All 8 cards were verified directly from live official bank production pages/CMS JSONs/PDFs on `2026-12-23`. **Critical temporal insight**: Both `2026 H2` (active today) and `2027 H1` (effective `2027/01/01`, 9 days away) are officially published and modeled via `effectiveFrom` / `effectiveTo` dates!

| # | Card | Reward Currency | Verified Period | Key Mechanics & Verified 2026→2027 Shifts | EU/UK Physical |
|---|---|---|---|---|---|
| 1 | **國泰世華 CUBE 卡** | 小樹點(信用卡) `1pt=NT$1` (per-tx round-half-up) | `2026 H2` & **`2027/1/1–6/30`** (`慶生月` Q1; cap cut `2027/3/1`) | 9 plans: L1/L2/L3 (`2%/3%/3.3%`) on `玩數位`/`樂饗購`/`趣旅行`; flat `2%` on `集精選`/`台塑家`/`全支付`; lock-in `固定回饋` (`1.2%` general incl. LINE Pay / `2.5%` foreign physical); `慶生月` (`3.5/5/10%`); `童樂匯` (`1%` insurance / `5%` / `10%`). **2027/1/1**: 7-11 → `台塑家`, 全聯 → `全支付` (now incl. PXPay), 淘寶/Booking/Airbnb/car rentals removed, domestic hotels limited to 10 groups. **2027/3/1**: monthly spend cap tightens from `Limit+500k` → `Limit+200k`. | ✅ Included |
| 2 | **永豐 DAWHO 現金回饋卡** | Cash to DAWHO TWD acct | `2026/7/1–2027/6/30` (identical) | **Legacy 7 bonus categories abolished!** All-channel general spend (incl. LINE Pay/街口 at general merchants): `大大` (`1%/2%`), `大戶` (`3.5%/4.5%`, +2.5% cap `NT$400/cycle = NT$16k`), `大戶Plus` (`5%/6%`, +4% cap `NT$1,000/cycle = NT$25k`), plus standalone EasyCard Auto-Load (`3%` cap `NT$100` / `5%` cap `NT$500`). Foreign base requires non-TW **and** non-TWD. | ✅ Included |
| 3 | **永豐 歐元幣倍卡 (EUR)** | Dom 1% TWD; Foreign 2% **EUR** to EUR acct; +4%/+2% TWD | `2026/7/1–2027/6/30` (identical) | **Legacy 懂匯/超匯 & NT$2k floor abolished!** Unified 2-task unlock (auto-debit+e-bill + AUM≥100k or DAWHO 大戶/Plus): `+4%` Selected Channels (foreign physical, 13 foreign e-comm/Suica/PASMO/ICOCA, all airlines/travel agencies/10 OTAs/Songshan parking → `6%` foreign / `5%` domestic travel) **SHARED cap `NT$800/billing cycle` (`NT$20k`) across EUR+JPY+USD**; New-App (incl. adding currency) Apple/Google Pay `+2%` **SHARED cap `NT$200/calendar month` (`NT$10k`) across EUR+JPY+USD**; **1.2% unlimited insurance** (MCC 6300). Direct EUR debit avoids spot FX spread! | ✅ Included |
| 4 | **永豐 日圓幣倍卡 (JPY)** | Dom 1% TWD; Foreign 2% **JPY** to JPY acct; +4%/+2% TWD | `2026/7/1–2027/6/30` (identical) | Same reward layers & shared caps as EUR 幣倍卡; optimal for JPY direct debit & pre-exchanged JPY (`-0.0006` discount). | ✅ Included |
| 5 | **永豐 美金幣倍卡 (USD)** | Dom 1% TWD; Foreign 2% **USD** to USD acct; +4%/+2% TWD | `2026/7/1–2027/6/30` (identical) | Same reward layers & shared caps as EUR 幣倍卡; optimal for USD direct debit (`-0.03` discount) & recommended among the 3 for non-EUR/JPY/USD foreign currencies (minimizes FX legs). | ✅ Included |
| 6 | **台新 Richart 卡** | 台新Point(信用卡) `1pt=NT$1` (per-tx floor truncation) | `2026/7/1–2027/12/31` (`Chill刷` 1.0→2.0 on `2027/1/1–3/31`) | Consolidated **7+1 daily switchable plans** (1x/day before 23:59 GMT+8, retroactive by `消費日`): requires Taishin auto-debit for `LEVEL 2` (else flat `1.3%`). `Chill刷` (`10%/5%/3.3%`), `Pay著刷` (`3.8%` 台新Pay/TWQR/**台新Pay+ JP/KR 0% FX fee**, `2.3%` LINE Pay/全盈+Pay), `天天刷`/`大筆刷`/`好饗刷`/`數趣刷`/`玩旅刷` (`3.3%`), `假日刷` (`2%` DGPA holidays incl. manual insurance & LINE Pay). Always-on `1.3%` insurance, `0.3%` base. Shared cap `Limit+NT$300k/cycle`. 7-11/FamilyMart via `台新Pay` only (max NT$3k/tx). | ✅ Included (`玩旅刷` 3.3%) |
| 7 | **滙豐 旅人無限卡** | 旅遊積分/哩程 (`1:1` across all 16 airlines incl. China Airlines + 3 hotel groups; 36-mo expiry) | `2026/10/1–2027/3/31` (extended unchanged) | Unlimited, no switching, no tier gating: Domestic `NT$18/mi`, Foreign (tx with FX fee on statement) `NT$10/mi`. At default `NT$0.50/mi` = `2.78%` dom / `5.00%` foreign gross (`3.50%` net after 1.5% FX). Cashback floor `NT$0.30/mi` (5,000 pts=NT$1,500); ALL Accor ~`NT$0.68/mi`. Insurance included unlimited; permissive on LINE Pay/街口/Apple·Google·Samsung Pay (excludes `iCash pay`/`FamiPay` at CVS & merchant 0% installments). | ✅ Included (`NT$10/mi`) |
| 8 | **玉山 U Bear 卡** | Direct TWD current-statement credit (base & +2% floored **separately** per tx) | `2026/9/1–2027/2/28` | Base domestic/foreign: `0%` (neither) / `0.5%` (e-bill OR E.SUN auto-debit) / `1.0%` (BOTH). Online/mobile pay `+2%` (requires e-bill; LINE Pay/街口/全支付/玉山Wallet TWQR/悠遊付 etc., **physical Apple/Google/Samsung Pay tap = offline base only!**), cap `NT$150/cycle` (`NT$7,500` spend, fallback to base). Merchant 0% online installment = `0% base + 2% online once on total` (excl. Apple TW). Designated digital subscriptions (`Netflix/ChatGPT/Gemini [Google One & Services]/Steam/Nintendo/PlayStation` — **Disney+ & Spotify removed!**): `10%`, cap `NT$100/cycle` (`NT$1,000` spend, **HARD CLIFF → 0% above cap**). | ✅ Included (`1%` base) |

---

## Feature Inventory

Every Survey feature is assigned to a milestone (none unassigned).

| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| F1 | **Versioned 8-Card Rules Dataset, Source Registry & JSON Schema** | Complete official 2026 H2 & 2027 H1 rules for all 8 cards in `cards.json`, JSON Schema 2020-12 (`cards.schema.json`), Zod validator (`validator.ts`), zh-TW/EN Taiwan+overseas merchant alias dictionary (`merchants.json`), and 16-entry official bank source registry (`sources.json`). | M1 | Spec Miners 1 & 2, Explorers 3 & 4 |
| F2 | **Pre-Checkout Quick Query & Smart Natural-Language Parser** | Fast lookup via merchant/category search, free-text zh-TW parser (e.g., `"日本藥妝 5000 日幣 Apple Pay"`, `"7-11 200 台新Pay"`), 1-tap Taiwan & overseas scenario chips, amount, currency (`TWD/JPY/EUR/USD/OTHER`), region (`TW/JP/EU_UK/US/OTHER`), channel (`physical/online`), payment method, installment type, and transaction date (`2026 H2` vs `2027 H1` preview toggle). | M2 (parser) + M3 (UI) | Explorer 3, Spec Miners 1 & 2 |
| F3 | **Deterministic Multi-Component Reward & Net-Rate Engine** | Exact per-card reward math: percentage & spend-per-point (`NT$18`/`NT$10`) modes; separate per-tx floor (`U Bear`, `Richart`) vs round-half-up (`CUBE`, `SinoPac`); shared cross-card cap groups with distinct reset cadences (`billing_cycle` vs `calendar_month` for 幣倍卡); partial cap overflow splitting & hard-cliff fallback (`U Bear` 10% → 0%); 1.5% FX fee deduction vs `台新Pay+` 0% FX waiver vs EUR/JPY/USD direct currency match bonus; configurable HSBC mile-to-TWD valuation; rule precedence (hard exclusions → plan/channel overrides → payment gate → rate/cap). | M2 | Spec Miners 1 & 2, Explorer 3 |
| F4 | **Switchable Plan, Membership Tier & Pitfall Warning Simulator** | Models daily switchable plans (`CUBE` 9 plans + `固定回饋` lock-in; `Richart` 7+1 plans + `Chill刷 1.0→2.0` + DGPA holiday check for `假日刷`) and membership tiers (`CUBE L1/L2/L3`, `DAWHO 大大/大戶/大戶Plus`, `幣倍 Tasks + New-App`, `Richart LEVEL 1/2`, `U Bear e-bill/auto-debit`). Toggle between "目前設定方案" and "顯示最佳可切換方案 (附切換提醒 & 當日衝突警告)". Emits structured pitfall badges (DCC foreign TWD trap, PChome/小樹購/康是美 mixed-cart poisoning, store-in-store, delayed capture auth date, U Bear hard cliff, no FX installment). | M2 (logic) + M3 (UI) | Spec Miners 1 & 2, Explorer 3 |
| F5 | **Monthly / Billing-Cycle Cap Usage Tracker** | `localStorage`-persisted cap spend ledger per cap group (DAWHO task bonus, DAWHO EasyCard auto-load, 幣倍卡 shared +4% cycle cap & shared +2% calendar-month cap, U Bear online +2% & 10% sub caps, CUBE/Richart high ceilings). Displays cap progress bars, clips partial overflow, and automatically promotes the next-best card. | M2 (store) + M3 (UI) | Explorer 3, Spec Miners 1 & 2 |
| F6 | **8-Card Official Rules Compendium & Detail Sheet** | Structured, filterable reference of all 8 cards showing issuer, reward currency, effective dates (`2026 H2` / `2027 H1` diff highlights), plans/tiers, caps, payment channel matrix, exclusions, HSBC travel perks, and clickable official bank URLs. | M3 | Spec Miners 1 & 2, Explorer 3 |
| F7 | **Wallet Personalization & Validated JSON Import/Export** | Enable/disable cards, edit personal tiers/plans/permanent credit limit/HSBC `NT$/哩` slider (`0.30–0.70`), export/import validated `cards-rules.v1.json` (with Zod error feedback so quarterly bank changes need no code edits), and reset to defaults. | M2 (store) + M3 (UI) | Explorer 3 |
| F8 | **Optional Gemini AI Advisor & Google AI Studio / Android Handoff Center** | Optional `@google/genai` advisor (`gemini-helium` default / `gemini-4-neon` option, BYOK or proxy, 100% zero-key local fallback) + mobile-first Material 3 UI with desktop Android phone-frame toggle + in-app Handoff Center exporting `cards-rules.v1.json`, `cards-rules.schema.json`, and copy-ready `AI_STUDIO_ANDROID_PROMPT.md` (incl. `OtaRuleRepository.kt`) + `docs/ai-studio-handoff/AI_STUDIO_WORKFLOW.md` (`metadata.json` included for AI Studio Web GitHub Sync). | M4 (+ OTA prompt update in M5) | Explorers 3 & 4 |
| F9 | **Month-End Automated AI Benefit Diffing Backend, OTA Sync & `AI監控` UI** | Automated GitHub Actions month-end (`UTC+8`, `17 14 28-31 * *` + next-day=`01` guard + `workflow_dispatch`) 2-stage **`gemini-helium` (multimodal JSON/HTML/PNG/PDF extraction) → `gemini-4-neon` (semantic diff & patch, free-tier `gemini-helium` high-thinking fallback)** backend (`scripts/monthly-rule-audit/`), 4-layer anti-hallucination gate (JSON Schema/Zod + domain invariants & blast-radius guard + full Vitest suite + Human PR Review default / optional gated non-breaking auto-publish), static GitHub Pages OTA artifacts (`public/ota/{audit-status.json,cards-rules.v1.json}`), client OTA sync & atomic offline fallback (`src/services/otaSync.ts`), and interactive **`AI監控` (`RuleMonitorView.tsx`)** tab showing next month-end countdown, 8-card sources & real expiry alerts, real **`2026 H2 → 2027 H1`** visual diff & approve/rollback showcase, manual trigger (offline deterministic + optional BYOK Gemini), and OTA check button. | M5 | Explorer 4, User Follow-up (`2026-12-23T08:20Z`) |

---

## Milestones

| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | **Scaffold, Data Contract, Source Registry & Verified 8-Card Ruleset** | Initialize Vite 8 + React 19 + TS + Tailwind v4 + Vitest + `@playwright/test@1.65.2` (`PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`) + `vite-plugin-singlefile` (`build` → `dist/` & `build:single` → `dist-single/index.html`, zero external CDN links) + `metadata.json` + `manifest.webmanifest`; implement `src/types/{card,audit}.ts`, `src/data/cards.schema.json`, `src/data/validator.ts`, `src/data/merchants.json`, `src/data/sources.json` (16 verified URLs), `src/data/cards.json` (complete 2026 H2 & 2027 H1 verified rules for all 8 cards) + `schema.test.ts`. | User `/plan` Approval (DONE) | `IN_PROGRESS` (`8eab2d73a76bdcadfcb1c06da073665e`) |
| M2 | **Deterministic Reward Engine, Query Parser & Wallet Store** | Implement `src/engine/{matcher,calculator,recommender,queryParser}.ts` and `src/state/walletStore.ts` (pre-configured with approved Q1/Q2/Q6 defaults) + exhaustive Vitest suites (`calculator.test.ts`, `recommender.test.ts`, `queryParser.test.ts`) covering all 8 cards' official edge cases. | M1 | `PLANNED` |
| M3 | **Mobile-First Material 3 Web Preview UI (Core Tabs)** | Implement `src/App.tsx` (5-tab Material 3 bottom nav shell + desktop phone-frame toggle + top `預覽 2027/1/1 新權益` toggle), `QuickCheckView.tsx`, `CardResultCard.tsx`, `WalletRulesView.tsx`, `CardDetailModal.tsx`, `SettingsProfileView.tsx` with cap progress meters and validated JSON import/export; verify BOTH `npm run build` and `npm run build:single` (`dist-single/index.html`). | M1, M2 | `PLANNED` |
| M4 | **Optional Gemini Advisor & AI Studio / Android Handoff Center** | Implement `src/services/geminiAdvisor.ts` (`@google/genai` Interactions API, `gemini-helium`/`gemini-4-neon` + offline fallback), `AIStudioExportView.tsx`, and `docs/ai-studio-handoff/{AI_STUDIO_ANDROID_PROMPT.md,AI_STUDIO_WORKFLOW.md}`. | M2, M3 | `PLANNED` |
| M5 | **Month-End AI Audit Backend, Static OTA Sync & `AI監控` Interactive UI** | Implement `.github/workflows/{monthly-rule-audit.yml,publish-ota.yml}`, `scripts/monthly-rule-audit/{index,fetcher,extractStage,diffStage,invariants,publishOta}.ts`, `public/ota/{audit-status.json,cards-rules.v1.json}`, `src/engine/ruleDiffer.ts`, `src/services/otaSync.ts`, `src/components/RuleMonitorView.tsx` (Tab 3 `AI監控`), embed Kotlin `OtaRuleRepository.kt` contract into `AI_STUDIO_ANDROID_PROMPT.md`, plus `ruleDiffer.test.ts`, `otaSync.test.ts`, `invariants.test.ts`; verify BOTH `dist/` and `dist-single/index.html` builds. | M1, M2, M3, M4 | `PLANNED` |
| E2E | **E2E Testing Track (Parallel Opaque-Box Playwright Suite)** | Independent opaque-box E2E test infrastructure (`TEST_INFRA.md`, `e2e/playwright.config.ts` using pre-installed `/opt/ms-playwright/chromium-1255`) and Tiers 1–4 test cases covering **F1–F9** (including 5-tab mobile bar `390x844`, `AI監控` diff approve/rollback → Tab 1 live update, mocked OTA `200`/`304`/offline, AND `dist-single/index.html` standalone `file://`/isolated interactive verification with zero network errors) on mobile & desktop, publishing `TEST_READY.md`. Owns ONLY `TEST_INFRA.md`, `TEST_READY.md`, and `e2e/**` (does NOT edit `package.json`). | User `/plan` Approval (parallel with M1–M5) | `IN_PROGRESS` (`8cd05296ab36b6ec6bbad4386b3080e0`) |
| Final | **Final Milestone: E2E Tiers 1–4 Pass + Tier 5 Adversarial Hardening** | Phase 1: 100% E2E Tiers 1–4 pass (sequential Tier 1→2→3→4, covering both `dist/` preview and `dist-single/index.html` offline standalone verification). Phase 2: White-box Challenger-initiated Tier 5 adversarial hardening (malformed JSON, OTA SHA-256 mismatch, future `schemaVersion`, missing card ID, out-of-range rate, HTTP 500/timeout, negative/zero/extreme amounts, cap boundaries, date transitions, viewport overflow, zero console errors). | M5, E2E (`TEST_READY.md`) | `PLANNED` |

---

## Interface Contracts

### `src/types/card.ts` ↔ `src/data/cards.schema.json` ↔ `src/engine/*`
- **Transaction Query (`QueryContext`)**:
  ```ts
  export type Currency = 'TWD' | 'JPY' | 'EUR' | 'USD' | 'OTHER';
  export type Region = 'TW' | 'JP' | 'EU_UK' | 'US' | 'OTHER_FOREIGN';
  export type Channel = 'physical' | 'online';
  export type PaymentMethod =
    | 'card' | 'apple_pay' | 'google_pay' | 'samsung_pay' | 'garmin_pay'
    | 'line_pay' | 'jkopay' | 'taishin_pay' | 'taishin_pay_twqr' | 'taishin_pay_plus'
    | 'pxpay_plus' | 'pxpay' | 'open_wallet' | 'my_famipay' | 'hi_pay'
    | 'esun_wallet_twqr' | 'easy_wallet' | 'icash_pay' | 'plus_pay' | 'skm_pay'
    | 'easycard_autoload' | 'other_wallet';
  export type InstallmentType = 'none' | 'merchant_0pct' | 'bank_0pct' | 'bank_interest';

  export interface QueryContext {
    rawQuery?: string;
    merchantId?: string;
    category: string;
    amountTWD: number;
    originalAmount?: number;
    txCurrency: Currency;
    region: Region;
    channel: Channel;
    paymentMethod: PaymentMethod;
    installmentType: InstallmentType;
    txDate: string; // YYYY-MM-DD (drives 2026 H2 vs 2027 H1, CUBE 2027-03-01 cap, DGPA holiday)
    isAutoDebitInsurance?: boolean;
  }
  ```
- **User Wallet Profile (`UserProfile`)**:
  - `enabledCardIds: string[]`
  - `cube: { level: 1 | 2 | 3; network: 'VISA' | 'MC' | 'JCB'; permanentCreditLimitTWD: number; isBirthdayMonth: boolean; hasKidsPlanUnlocked: boolean; lockedToFixedPlan: boolean; activePlanId: string }`
  - `sinopac: { dawhoTier: 'DADA' | 'DAWHO' | 'DAWHO_PLUS'; hasDawhoTasks: boolean; hasDualCurrencyTasks: boolean; isDualCurrencyNewApp: boolean }`
  - `taishin: { hasAutoDebitLevel2: boolean; permanentCreditLimitTWD: number; activePlanId: string }`
  - `hsbc: { twdPerMile: number }` (default `0.50`, presets `0.30 / 0.40 / 0.50 / 0.60 / 0.68`)
  - `esun: { hasEBill: boolean; hasAutoDebit: boolean }`
  - `planMode: 'optimal_switch' | 'current_plan_only'`
  - `includeFxFeeInNet: boolean` (default `true`)
  - `capUsage: Record<string, { usedRewardTWD?: number; usedSpendTWD?: number; periodKey: string }>`
- **Engine Entry Points**:
  - `parseQuickQuery(text: string, defaults?: Partial<QueryContext>): ParsedQueryResult`
  - `recommendCards(query: QueryContext, profile: UserProfile, ruleset: CardRuleset): RecommendationOutput`
  - Returns `RecommendationResult[]` sorted by `netRewardTWD` desc (tie-breakers: `currencyMatchBonus`, `grossRewardTWD`, `noSwitchRequired`), each carrying: `cardId`, `eligible`, `exclusionReason?`, `appliedPlanId?`, `requiresPlanSwitch`, `switchInstruction?`, `grossRate`, `fxFeeRate`, `netRate`, `grossRewardTWD`, `fxFeeTWD`, `netRewardTWD`, `rawPointsOrMiles`, `rewardUnitLabel`, `capImpact` (`capGroupId`, `remainingBefore`, `clippedAmount`, `hardCliffApplied`), `currencyMatchBadge?`, `warnings[]`, `formulaExplanation`.

### `src/types/audit.ts` ↔ `scripts/monthly-rule-audit/*` ↔ `public/ota/*` ↔ `src/services/otaSync.ts`
- **Source Registry (`src/data/sources.json`)**: Array of 16 verified `SourceEntry` records (`sourceId`, `cardIds`, `bank`, `url`, `mirrorUrl?`, `format`: `'aem_json'|'html'|'image_png'|'pdf'`, `fetchStrategy`: `'http_json'|'http_html'|'http1_browser_headers'|'binary_asset'`, `verifiedExpiry`).
- **Static OTA Manifest (`public/ota/audit-status.json`)**:
  - `{ schemaVersion: 1, rulesetVersion, publishedAt, lastAuditAt, nextScheduledAuditAt, rulesUrl, rulesSha256, auditStatus: 'up_to_date'|'changes_pending_review'|'updated'|'partial_fetch_warning', pendingPrUrl?, changesSummary: AuditDiffItem[], sourceHealth: SourceHealthItem[] }`.
- **Client OTA Sync (`src/services/otaSync.ts` & Phase 2 Android `OtaRuleRepository.kt`)**:
  - `checkAndSyncOtaRules(config: { statusUrl: string; currentVersion: string; currentSha256?: string; etag?: string; timeoutMs?: number }): Promise<OtaSyncResult>`
  - Enforces: `credentials: 'omit'`, `If-None-Match` ETag check, `schemaVersion === 1` major compatibility gate, SHA-256 verification against `rulesSha256`, Zod (`validator.ts`) + Domain Invariant (`invariants.ts`) validation, atomic `localStorage`/`DataStore` cache swap, and guaranteed fallback to bundled `src/data/cards.json` on any error.
- **Deterministic Diff & Schedule Math (`src/engine/ruleDiffer.ts`)**:
  - `getNextMonthEndTaipei(now?: Date): Date` (computes exact `22:17 Asia/Taipei` on last calendar day of month across 28/29/30/31-day & leap-year months)
  - `computeRulePeriodDiff(ruleset: CardRuleset, fromDate: string, toDate: string): AuditDiffReport`
  - `analyzeSourceExpiries(sources: SourceEntry[], todayIso: string): ExpiryAlert[]`

### `src/services/geminiAdvisor.ts` ↔ UI
- `analyzeQueryWithGemini(rawText: string, config: { apiKey?: string; endpoint?: string; model: 'gemini-helium' | 'gemini-4-neon' }): Promise<AdvisorResult>`
- `analyzeNoticeDiffWithGemini(noticeText: string, currentRules: CardRuleset, config: ...): Promise<AuditDiffReport>` (optional BYOK structured-output diff preview in `AI監控` using `response_format: { type: 'text', mime_type: 'application/json', schema }`)
- Uses `@google/genai` `Interactions API` when explicitly configured; cleanly returns deterministic local fallback when no API key/endpoint is configured (never blocks core UX).

---

## Code Layout

```text
/home/antigravity/
├── PROJECT.md
├── package.json
├── tsconfig.json
├── vite.config.ts
├── metadata.json                             # Google AI Studio Build metadata
├── index.html                                # lang="zh-Hant-TW", mobile viewport, PWA manifest
├── .github/
│   └── workflows/
│       ├── monthly-rule-audit.yml            # 17 14 28-31 * * + TZ=Asia/Taipei guard + workflow_dispatch
│       └── publish-ota.yml                   # Deploys validated public/ota/* to GitHub Pages on PR merge + git tag
├── scripts/
│   └── monthly-rule-audit/
│       ├── index.ts                          # CLI entrypoint (--dry-run, --force, --cards=...)
│       ├── fetcher.ts                        # Resilient GET fetcher, Content-Type guard, HTTP/1.1, Playwright fallback, SHA-256 cache
│       ├── extractStage.ts                   # Stage 1: gemini-helium multimodal (JSON/HTML/PNG/PDF) structured extraction
│       ├── diffStage.ts                      # Stage 2: gemini-4-neon (auto-fallback gemini-helium high) semantic diff & patch
│       ├── invariants.ts                     # Layer 2 domain invariant & blast-radius validator (shared w/ client & tests)
│       └── publishOta.ts                     # Generates public/ota/audit-status.json + cards-rules.v1.json + SHA-256
├── public/
│   ├── manifest.webmanifest
│   └── ota/
│       ├── audit-status.json                 # Lightweight OTA manifest + sourceHealth + changesSummary
│       ├── cards-rules.v1.json               # Canonical published ruleset matching cards.schema.json
│       └── audit-reports/                    # Monthly archived JSON diff reports (YYYY-MM.json)
├── src/
│   ├── main.tsx
│   ├── App.tsx                               # 5-tab Material 3 bottom nav + desktop phone-frame toggle
│   ├── index.css                             # Tailwind v4 + Material 3 color/surface tokens
│   ├── types/
│   │   ├── card.ts
│   │   └── audit.ts                          # SourceEntry, AuditDiffItem, AuditDiffReport, OtaAuditStatus
│   ├── data/
│   │   ├── cards.json                        # Authoritative 8-card 2026 H2 + 2027 H1 ruleset
│   │   ├── cards.schema.json                 # JSON Schema 2020-12 (shared w/ Phase 2 Android & CI)
│   │   ├── merchants.json                    # zh-TW + EN merchant & category aliases
│   │   ├── sources.json                      # 16 verified official source URLs across all 8 cards / 5 banks
│   │   └── validator.ts                      # Zod runtime schema & invariant validator
│   ├── engine/
│   │   ├── matcher.ts
│   │   ├── calculator.ts
│   │   ├── recommender.ts
│   │   ├── queryParser.ts
│   │   └── ruleDiffer.ts                     # Deterministic 2026H2↔2027H1 diff, expiry analyzer, Asia/Taipei month-end calc
│   ├── state/
│   │   └── walletStore.ts                    # UserProfile, cap ledger, OTA override cache & bundled rollback
│   ├── services/
│   │   ├── geminiAdvisor.ts                  # Optional @google/genai (gemini-helium / gemini-4-neon) + local fallback
│   │   └── otaSync.ts                        # Client OTA fetch (ETag, SHA-256, schemaVersion, Zod, atomic cache)
│   ├── components/
│   │   ├── QuickCheckView.tsx                # Tab 1 (快查)
│   │   ├── CardResultCard.tsx
│   │   ├── WalletRulesView.tsx               # Tab 2 (權益庫)
│   │   ├── CardDetailModal.tsx
│   │   ├── RuleMonitorView.tsx               # Tab 3 (AI監控): countdown, sources/expiry, real 2026→2027 diff review, manual audit & OTA
│   │   ├── SettingsProfileView.tsx           # Tab 4 (設定)
│   │   └── AIStudioExportView.tsx            # Tab 5 (匯出)
│   └── __tests__/
│       ├── schema.test.ts
│       ├── calculator.test.ts
│       ├── recommender.test.ts
│       ├── queryParser.test.ts
│       ├── ruleDiffer.test.ts
│       ├── otaSync.test.ts
│       └── invariants.test.ts
├── e2e/
│   ├── playwright.config.ts                  # Uses pre-installed /opt/ms-playwright/chromium-1255
│   └── *.spec.ts
└── docs/
    └── ai-studio-handoff/
        ├── AI_STUDIO_ANDROID_PROMPT.md       # Includes Kotlin OtaRuleRepository.kt static OTA contract
        └── AI_STUDIO_WORKFLOW.md
```
