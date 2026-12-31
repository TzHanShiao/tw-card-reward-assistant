# Google AI Studio & Android 兩階段銜接手冊

## 一、主路徑：Google AI Studio Native Android Build Mode（Kotlin + Jetpack Compose）

1. 在網頁預覽版確認所有 **18 張信用卡**規則（規則版本：`2026.12.30-v2`，含 52 筆店家／Chill刷 10% 品牌、持有卡片篩選、雙幣平均匯率比較）與 UI 體驗皆核可後，切至 **Tab 5「匯出」**。
2. 點擊下載 `cards-rules.v1.json` 與 `cards-rules.schema.json`，並複製 **AI Studio Android Prompt**（或直接複製 [AI_STUDIO_ANDROID_PROMPT.md](./AI_STUDIO_ANDROID_PROMPT.md)）。
3. 前往 [Google AI Studio](https://aistudio.google.com/) → 開啟 **Android Build Mode** → 貼上 Prompt 並附上 `cards-rules.v1.json`。
4. 在雲端 Pixel 模擬器確認畫面與試算（如 `碳佐麻里` → 台新 Richart Chill刷 10% 第一名、手機版通路選擇 BottomSheet 不卡住）無誤後，用 Chrome / Edge 連接 Android 手機（開啟 USB 偵錯），點擊 **Install on Device (WebUSB)** 一鍵安裝 APK。
5. **免重裝 APK 自動更新權益**：Prompt 已內嵌 `OtaRuleRepository.kt`，當本專案推送至 GitHub 並開啟 GitHub Pages 後，手機 App 每月底自動從靜態 OTA（`https://tzhanshiao.github.io/tw-card-reward-assistant/ota/audit-status.json`）拉取最新審核通過的規則 JSON（含 SHA-256 與 Schema 雙重驗簽，斷網時自動使用本地快取）。

## 二、Web Build Mode 雙向同步（GitHub Sync）

- 專案根目錄已內建標準 `metadata.json`、`vite.config.ts`、`package.json`。
- 推送至 GitHub（`TzHanShiao/tw-card-reward-assistant`）後，可在 Google AI Studio Web Build Mode 點擊 `+ → Import from GitHub` 匯入。
- 注意：AI Studio 不會自動背景拉取新的 commit，每次 GitHub 更新後請於 AI Studio 專案內手動 **Sync / Pull** 最新 `main` 分支。

## 三、月底自動 AI 比對後台啟用步驟（零雲端帳單 `$0/月`）

1. 本專案已推送至公開 GitHub Repository，並在 `Settings → Pages` 使用 **GitHub Actions** 作為發布來源。
2. 在 `Settings → Secrets and variables → Actions` 新增 Secret：`GEMINI_API_KEY`（免費版或付費版皆可；免費版自動使用 `gemini-helium` 達成 `$0/月`）。
3. 每月最後一日台灣時間 `22:17` 自動執行 `.github/workflows/monthly-rule-audit.yml`：
   - 偵測到權益變動時自動開啟 PR（附前後對照 Diff、官方佐證與 Vitest 測試結果）。
   - 按下 **Merge** 後，`.github/workflows/publish-ota.yml` 自動發布最新 OTA 規則至 GitHub Pages 並建立 `rules-vYYYY.MM.DD-*` 回滾標籤。
