# Google AI Studio Native Android Build Mode Prompt (Kotlin + Jetpack Compose Material 3)

請使用 **Kotlin + Jetpack Compose (Material 3)** 建置單一 Activity 的「台灣 8 張主力信用卡消費前回饋快查」原生 Android App，並嚴格遵守以下資料契約、UI/UX 與 OTA 更新架構：

---

## 1. 資料契約（Single Source of Truth）
- 將随附的 `cards-rules.v1.json` 放入 `app/src/main/assets/cards-rules.v1.json`。
- 依 `cards-rules.schema.json` 建立 `kotlinx.serialization` `@Serializable data class`（包含 `bonusConditions` 活動加碼與登錄條件、`capGroups` 跨卡共用上限池與雙重置週期）。
- 支援以下 8 張台灣信用卡（含 2026 H2 與 2027 H1 雙時期官方規則）：
  1. 國泰世華 CUBE 卡（9 方案；2027/1/1 7-11 移至「台塑家」、全聯移至「全支付」；2027/3/1 月上限縮減）
  2. 永豐 DAWHO 現金回饋卡（全通路三級制：大大 1%/2%、大戶 3.5%/4.5%、大戶Plus 5%/6%；悠遊卡自動加值獨立池）
  3. 永豐 歐元幣倍卡 (EUR)
  4. 永豐 日圓幣倍卡 (JPY)
  5. 永豐 美金幣倍卡 (USD)（三張幣倍卡歸戶共用 +4% NT$800/帳單週期 與 新戶 Apple/Google Pay +2% NT$200/消費曆月）
  6. 台新 Richart 卡（7+1 切換刷、LEVEL 2 自扣、Chill刷 2.0 2027 Q1 10%/5%、台新Pay+ 日韓免 1.5% 海外手續費）
  7. 滙豐 旅人無限卡（國內 NT$18/哩、國外 NT$10/哩無上限、16 航空含華航 1:1；支援 NT$0.30–0.70 估值滑桿）
  8. 玉山 U Bear 信用卡（基本 0.5%/1.0%、網購/指定行動支付 +2% 上限 NT$150、6 大指定數位訂閱 10% 上限 NT$100 且超額硬斷崖歸 0%；Disney+ 與 Spotify 已移除）

---

## 2. 介面架構（Material 3 `NavigationBar` 5 分頁）
1. **Tab 1「快查」（Pre-Checkout Quick Check）**
   - 頂部快捷列：`預覽 2027 新權益` 開關、`最佳切換方案 / 僅依目前方案` 切換、`扣除 1.5% 海外手續費` 開關。
   - **① 消費通路 / 商家（獨立卡片）**：
     - 顯示一張寬大好點的「已選通路類別」互動卡片按鈕（含圖示、分類名稱與提示）。點擊開啟 **Material 3 `ModalBottomSheet` 分組類別選擇視窗**（兩欄大卡片，最小高度 `60dp`），分成 4 大組：
       - 日常消費：一般通路消費、餐廳／餐飲、小額餐飲／手搖、百貨公司、超商 (7-11/全家)、全聯福利中心、量販 (家樂福等)
       - 線上與訂閱：國內網購、海外網購、數位訂閱
       - 交通與旅遊：高鐵／交通、機票／住宿旅遊、日本實體、歐洲實體、美國實體
       - 其他常規：保費、悠遊卡自動加值
     - 下方保留獨立的「指定商家名稱搜尋框」（如：壽司郎、星巴克、7-11、ChatGPT）。
   - **② 消費金額與幣別（獨立常駐卡片）**：大字體數字輸入欄（`KeyboardType.Decimal`）＋ 幣別下拉（TWD/JPY/EUR/USD/其他）＋ 常用金額快捷鈕＋ 即時台幣換算參考。
   - **③ 支付與結帳方式（獨立卡片）**：支付方式、實體門市／線上 App、一次付清／分期設定。
   - **推薦排行卡片**：顯示淨回饋金額（NT$）、淨回饋率（%）、切換方案提醒、跨卡共用上限進度條、**外幣存款平均換匯匯率比較徽章**、以及可展開的「明細與活動加碼 / 登錄條件」。

2. **Tab 2「權益庫」**：可依銀行篩選 8 張卡，點開詳情 Sheet 檢視完整方案、2027 異動、**活動加碼與登錄條件（`bonusConditions`）**、排除清單與官方連結。

3. **Tab 3「AI監控」**：顯示下次月底精準最後一日（`22:17 UTC+8`）稽核倒數、8 張卡到期倒數、真實 `2026 H2 → 2027 H1` Diff 審核與一鍵連動快查、以及「檢查遠端 OTA 規則更新」按鈕。

4. **Tab 4「設定」**：
   - 個人等級設定（CUBE L1/L2/L3、DAWHO 大大/大戶/大戶Plus、幣倍卡 +4%/+2% 任務、台新 LEVEL 2、玉山 e化/自扣、滙豐每哩估值滑桿 `0.30–0.70`）。
   - **雙幣卡外幣存款與平均換匯匯率設定**（JPY / EUR / USD 各自獨立「已有外幣存款」開關與平均匯率輸入框）：有存款時自動將 `(即期成本 − 平均換匯成本)` 納入淨回饋與即期卡比較；無存款則以即期匯率計算。
   - 6 大上限池本期已用額度帳本（持久化於 **Jetpack DataStore**）。

5. **Tab 5「匯出」**：顯示目前規則版本、OTA 來源與 JSON 匯出檢視。

---

## 3. 靜態 HTTPS OTA 規則同步（`OtaRuleRepository.kt` — 免重裝 APK 更新）
- 遠端 OTA 清單 URL：`https://tzhanshiao.github.io/tw-card-reward-assistant/ota/audit-status.json`
- 啟動時優先讀取 Jetpack DataStore 已驗證快取，無快取則讀取 `assets/cards-rules.v1.json`（離線零延遲）。
- 背景以 `GET` 檢查 `audit-status.json`（支援 `ETag`）→ 確認 `schemaVersion == 1` → 若 `rulesetVersion` 不同則下載 `cards-rules.v1.json` → 驗證 **SHA-256** ＋ `kotlinx.serialization` 解析 ＋ **8 張卡領域不變量**（不可缺卡、幣倍三卡共用雙週期上限、U Bear 訂閱斷崖為 0）→ 原子寫入 DataStore。
- 任何斷網、雜湊不符或格式錯誤皆安全中止並保留原本可用規則。
