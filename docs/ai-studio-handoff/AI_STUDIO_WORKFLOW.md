# Google AI Studio & Android 兩階段銜接手冊

## 一、主路徑：Google AI Studio Native Android Build Mode（Kotlin + Jetpack Compose）

1. 在網頁預覽版確認所有 8 張信用卡規則與 UI 體驗皆核可後，切至 **Tab 5「匯出」**。
2. 點擊下載 `cards-rules.v1.json` 與 `cards-rules.schema.json`，並複製 **AI Studio Android Prompt**。
3. 前往 [Google AI Studio](https://aistudio.google.com/) → 開啟 **Android Build Mode** → 貼上 Prompt 並附上 `cards-rules.v1.json`。
4. 在雲端 Pixel 模擬器確認畫面與試算無誤後，用 Chrome / Edge 連接 Android 手機（開啟 USB 偵錯），點擊 **Install on Device (WebUSB)** 一鍵安裝 APK。
5. **免重裝 APK 自動更新權益**：Prompt 已內嵌 `OtaRuleRepository.kt`，當您將本專案推送至 GitHub 並開啟 GitHub Pages 後，手機 App 每月底自動從靜態 OTA 拉取最新審核通過的規則 JSON（含 SHA-256 與 Schema 雙重驗簽，斷網時自動使用本地快取）。

## 二、Web Build Mode 雙向同步（GitHub Sync）

- 專案根目錄已內建標準 `metadata.json`、`vite.config.ts`、`package.json`。
- 待您核可後推送至您的 GitHub 帳號（`TzHanShiao`），即可在 Google AI Studio Web Build Mode 點擊 `+ → Import from GitHub` 雙向同步編輯。

## 三、月底自動 AI 比對後台啟用步驟（零雲端帳單 `$0/月`）

1. 將本專案推送至公開 GitHub Repository，並在 `Settings → Pages` 選擇 **GitHub Actions** 作為發布來源。
2. 在 `Settings → Secrets and variables → Actions` 新增 Secret：`GEMINI_API_KEY`（免費版或付費版皆可；免費版自動使用 `gemini-helium` 達成 `$0/月`）。
3. 每月最後一日台灣時間 `22:17` 自動執行 `.github/workflows/monthly-rule-audit.yml`：
   - 偵測到權益變動時自動開啟 PR（附前後對照 Diff、官方佐證與 Vitest 測試結果）。
   - 您按下 **Merge** 後，`.github/workflows/publish-ota.yml` 自動發布最新 OTA 規則至 GitHub Pages 並建立 `rules-vYYYY.MM.DD-*` 回滾標籤。
