# StrawMoneyBook Web / PWA 能力矩陣

本文以 `frontend/src` 的平台分流、API 與原生 plugin 呼叫為準；Web/PWA 與 Android/iOS 原生版共用帳本資料模型，但不代表硬體或背景執行能力相同。

## Browser/PWA 可直接使用

- 核心記帳、帳本、預算、分析、搜尋、日曆、資產、借貸、報銷／請款單、訂閱等頁面由同一 Vue app shell 提供。
- 本機帳本透過 Web SQLite/WASM 與瀏覽器儲存層運作；支援頁面內資料操作。
- JSON/CSV 匯入與匯出使用瀏覽器檔案選擇器及下載，不要求原生檔案系統 plugin。
- WebDAV 手動／排程備份走 Web fetch；使用者的 WebDAV 主機須允許網站來源的 CORS。
- iPhone Safari 可「加入主畫面」；其他支援 Web App manifest 的瀏覽器可依瀏覽器提供的安裝入口安裝。
- 語音輸入使用瀏覽器 `SpeechRecognition` / `webkitSpeechRecognition`（若瀏覽器未提供該 API，功能會回報不支援；不保證跨瀏覽器一致）。

## Browser/PWA 可用，但依賴服務或替代介面

- **Google Drive app-data 備份／還原**：Web 使用 Google Identity Services redirect authorization-code flow；API 透過既有 `auth_nonces` 資料表簽發短效 state，callback 會以伺服器端單次消耗並以短效 HttpOnly cookie 綁定瀏覽器；再於 `https://api.strawmb.com/api/google/oauth/callback` 驗證 state 並交換 code。access token 僅留在頁面記憶體，refresh token 由 API 加密後保存在 HttpOnly cookie。目前 API routes、state-service 使用的 active server secret 與精確來源 credentialed CORS 已部署；live smoke 已驗證 state issue/consume、callback denied redirect 與 replay 拒絕，未交換 Google 授權碼。Google OAuth client 須登記 `https://www.strawmb.com`／`https://strawmb.com` JavaScript origins 及 callback redirect URI；仍須完成真實 OAuth 授權、Drive 備份／還原／refresh／revoke E2E，通過前不得宣稱正式網站 OAuth 可用。
- **Google Drive 自動備份**：頁面開啟時可執行資料變更與週期檢查；瀏覽器可能節流背景頁面，關閉分頁／PWA 後不保證排程會執行。此站已配置 Service Worker 供離線開啟殼層；iOS PWA 不保證背景排程，自動備份於前景（回到 App、焦點、連線恢復）補跑，不承諾背景同步。
- **電子發票載具同步**：Android 可走原生自動化；Web 走已登入且設定完成的後端 scrape API／captcha 流程，仍受會員資格、API health、憑證與 captcha 狀態限制。
- **銀行同步**：自動化僅限已實作的 Android 原生 provider。Web 提供支援狀態與 CSV 匯入退路，不可把銀行原生自動化描述成 Web 功能。
- **檔案與分享操作**：瀏覽器以下載、檔案選擇器及 Web Share（若支援）取代原生 filesystem／share plugin；不保證每個瀏覽器都有相同選項。

## 原生限定或 Web 不保證

- Android 桌面小工具與 Wear OS companion。
- Android 原生銀行網站自動化、原生 plugin / activity result 流程。
- Capacitor Local Notifications 排程提醒；瀏覽器 Web Notification 不是目前的等價實作，亦不能取代關閉頁面後的本機排程。
- Google Play 原生購買流程、App 更新 plugin 與原生安全鎖／裝置整合。
- 任何依賴 Android/iOS plugin、原生背景工作、通知排程或硬體整合的能力，除非明確有 Web provider，否則維持原生限定。

## 驗收界線

- PWA 可安裝不等於離線可用；web 版已配置 Service Worker 供離線開啟殼層，離線寫入與共同帳本待同步行為以 `StrawMoneyBook_Features_Map.md` 為準，API 與第三方授權仍需網路。
- 前端程式碼與 source/unit tests 通過不等於 Google OAuth、Drive 備份／還原已在正式環境可用。正式宣告前仍需核對 Google Cloud 設定、後端 secret、API CORS/cookie 回應、真實授權、上傳／還原／refresh／revoke 與 app-shell Playwright。
- Web 自動備份只在頁面 runtime 可執行；不得宣稱 browser/PWA 關閉後有可靠背景排程。
- Google Drive 帳本同步是既有的另一條功能流程，不與本文件新增的 `drive.appdata` 備份 OAuth 流程混為一談；未另行端到端驗證前，不宣稱兩者的 Web 可用性相同。
