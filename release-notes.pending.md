# Pending Release Notes

---

## v1.7.8
- StrawMB 報銷與請款單合併為同一頁：待報銷、請款中、已入帳三段在同一頁切換（不新增瀏覽紀錄），返回鍵不再在報銷與請款單之間來回循環。

## v1.7.7
- StrawMB 報銷、請款單與預算頁 UX 重設計（參考 Daak「先看額度、再進去改」）：報銷與請款單共用「流程摘要」（回收進度環＋待報銷／請款中／已入帳三段，可直接切換）；報銷列表每列常駐 checkbox（只以 checkbox 顯示選取狀態），勾選後底部固定動作列提供作廢／標記已報銷／加入請款單（選取項目會帶入請款單草稿），長按列開啟更多動作；新增請款單改為三步驟（選項目、對象與標題、確認）；預算顯示頁第一屏改為剩餘金額進度環與今日額度，發薪週期上一期／本期／下一期獨立一行，分類改為預設列共同預算池、點入子頁看池內項目（無池時直接列項目）。不更動資料模型與 API。

## v1.7.6
- StrawMB iOS 修正原生導覽列消失：tab bar 改為浮在 WebView 之上並回報高度給網頁保留空間（不再把高度回灌 safe-area 造成版面迴圈）；原生設定完成前或失敗時保留 Vue 導覽列；底部 sheet 開啟時暫時收起原生 tab bar。
- StrawMB iOS 新增 SideStore 來源 `frontend/public/sidestore.json`（來源網址 `https://raw.githubusercontent.com/StrawCoding/StrawMoneyBook/main/frontend/public/sidestore.json`）；v* tag 時 `ios-ipa.yml` 會把未簽章 IPA 附到 GitHub Release，來源檔的下載網址指向該資產，版本隨 `sync:app-update-manifest` 自動更新。

## v1.7.5
- StrawMB UI/UX：Web/PWA 移除與瀏覽器返回手勢重疊的頁面進出場動畫，保留頁內互動與原生頁面切換；底部導覽改善選取狀態、鍵盤焦點與至少 44px 高的操作區；首頁交易支援 Enter/Space、放大搜尋與日曆按鈕、改善窄螢幕金額與標題換行。
- StrawMB iOS 原生元件替換 Vue 互動：iOS 上日期時間／時間選擇改用 UIDatePicker、8 處刪除與確認改用 UIAlertController、匯出分享改用系統分享面板（UIActivityViewController），並提供觸覺回饋橋接（`NativeUI`／`FileShare` Swift 外掛）；Android 與網頁維持原行為。尚未在 Xcode／真機驗證。
- StrawMB 新增 iOS 版（IPA）：加入 Capacitor iOS 專案（CocoaPods）與 GitHub Actions `ios-ipa.yml`（macOS runner；未設簽章 secrets 時產出未簽章 IPA，設齊 `IOS_CERT_P12_BASE64`／`IOS_CERT_PASSWORD`／`IOS_APP_PROFILE_BASE64`／`IOS_WIDGET_PROFILE_BASE64`／`IOS_TEAM_ID` 後產出簽章 IPA）。
- StrawMB iOS 原生 Swift 部件：Apple 原生 WidgetKit + SwiftUI + Swift Charts 桌面／鎖定畫面小工具（本月收支、快速記帳），經 App Group 與 Swift `HomeWidget` Capacitor 外掛同步；JS 端與 Android 共用同一契約。尚未在 Xcode／真機驗證。
- StrawMB iOS 導覽列改用原生 UITabBar（SF Symbols、點選觸覺回饋），Vue 底部導覽列僅在 Android／網頁使用；兩者共用同一份導覽項目。

## v1.7.4

- StrawMB 匯出分享：分析頁、分析列印頁、請款單詳情／列表與資料管理的 PDF／CSV 匯出結果新增「分享檔案」；Android 改用 ACTION_SEND 系統分享（修正分享到 Messenger 失敗），網頁版（支援 Web Share 的瀏覽器，含 iOS Safari）同步支援分享。
- StrawMB 網頁版 iOS RWD 優化：移除禁止縮放的 viewport 設定、觸控裝置上小於 16px 的輸入框提升到 16px（避免 iPhone Safari 聚焦時放大）、`100vh` 補 `dvh` fallback、安全區內距補強（安全遮罩、對話框）、日期欄位不再撐破版面、軟鍵盤出現時底部 sheet 會抬高。
- StrawMB 網頁版離線殼層：新增 Service Worker（僅網頁版，不影響 Android APK），可離線開啟 App；離線時頂部顯示橫幅與共同帳本待同步數，連線後自動補同步與補備份。
- StrawMB 網頁版隱藏 Google Play 相關項目（版本頁最新版本與檢查更新、Play 下載連結、會員頁 Play 說明、開發者 Play 診斷）；網頁版不再做 Play 更新檢查。Android 行為不變。
- StrawMB 網頁版自動備份改為前景補跑：回到 App、切回視窗或連線恢復時檢查到期備份（iOS PWA 無背景執行）；iOS Safari 分頁會提醒加入主畫面以降低資料被清除的風險。
- StrawMB 網頁版切換頁面順暢度改善：底部分頁切換改為同時淡入淡出（150ms，僅 opacity），取代逐頁等待的過場，減少 iOS Safari 與主畫面 App 切換分頁時的掉幀。

## v1.7.3
- StrawMB 網頁版補上 PWA 安裝設定，可由 iPhone Safari「加入主畫面」以獨立視窗使用；目前仍需網路連線，Android 原生功能不隨 PWA 提供。
- StrawMB 網頁/PWA 加入 Google Drive app-data 備份與還原：Web GIS authorization-code flow、記憶體 access token、API 加密 HttpOnly refresh-cookie，並啟用頁面 runtime 的自動備份；API routes、state-service active server secret 與精確來源 credentialed CORS 已部署，live smoke 驗證 state issue/consume、callback denied redirect 與 replay 拒絕；Google OAuth client origins／callback redirect URI、真實授權及 Drive 備份／還原／refresh／revoke E2E 尚未驗證；Web 採由 API 在既有 `auth_nonces` 資料表簽發並原子單次消耗的短效 state，另以 HttpOnly cookie 綁定瀏覽器 callback；不依賴 GitHub Pages 無法設定的 COOP popup header；關閉瀏覽器頁面後不保證背景排程。

## v1.7.2
- Google Drive／JSON 備份還原：匯入 schema 合約補齊 migration 051 的 `reimbursement_items.amount_manual_override`（缺欄位仍允許舊備份使用 DB default `0`，值限 `0/1`），避免合法備份在清除前被誤判為未知欄位。

## v1.7.1
- Android Play AAB 建置注入並驗證 Google Web Client ID，避免登入時顯示缺少 `VITE_GOOGLE_WEB_CLIENT_ID`。

## v1.6.47
- 請款單列表：補上 `isClaimCollecting` 匯入，修正建立請款後列表渲染崩潰導致整頁空白。

## v1.6.46
- 請款單列表：強制取消 habitat stack 進場透明狀態；列表改 flex 版面；減少動態模式下 stack 區塊可見性保險。

## v1.6.45
- 請款單列表：移除 TransitionGroup，修正 WebView 下列項完全不顯示；列表樣式改由全域 habitat-ui 套用。

## v1.6.43
- 請款單列表（現代版型）：修正進行中筆數有顯示但列表空白；modern 卡片樣式；避免 motion-list 在 WebView 卡在透明。

## v1.6.42
- 請款單：列表編輯時已匯入項目會正確顯示（即使來源交易已不在可導入清單）；開啟編輯時自動切到對應分頁；詳細頁無項目時顯示提示。

## v1.6.41
- 請款單：入帳改在詳細頁開啟（列表「入帳」會導向詳細並開表單）；移除詳細頁「還原請款」按鈕。

## v1.6.39
- 草稿請款單：導入報銷項目金額隨來源交易待報銷額即時同步；若請款金額曾手動修改則不再自動變更。

## v1.6.38
- 交易列表：可報銷標籤改為凡 `is_reimbursable` 支出皆顯示（待報銷綠色「報銷」、已入帳灰色「已報銷」）；修正欄位讀取。

## v1.6.37
- 交易列表：待報銷支出改顯示綠色「報銷」標籤（標題與金額維持原樣；首頁、日曆、帳戶、搜尋、預算、分析分類）。

## v1.6.36
- 交易列表：標為可報銷且尚未完成入帳的支出，以綠色「報銷」標籤顯示（首頁、日曆、帳戶、搜尋、預算、分析分類明細）。

## v1.6.34
- 請款單：部分入帳後編輯儲存不再撤銷入帳交易與入帳紀錄；僅重算項目結算，淨額不可低於已入帳金額。

## v1.6.32
- 華南銀行 sync：略過活存明細中金融卡「簽帳扣／金融卡交易立即扣款」結清算列，避免與「簽章金融卡交易」消費重複匯入；CSV 匯入同規則。

## v1.6.31
- 資產帳戶：支援封存與恢復；資產帳戶管理可「顯示已封存」並一鍵還原；帳戶編輯改為明確「封存帳戶」；記帳選單與群組統計不含已封存帳戶。

## v1.6.30
- 銀行同步：Android 自動化維持背景執行緒 + WebView 主執行緒；connect/sync 完成後自動退回 App；Capacitor 推送 `bankAutomationProgress`（%）；連線頁／建立精靈顯示進度條。

## v1.6.29
- 銀行同步建立精靈：第一銀行／華南改 radio + label 選取，修正 Android 點卡片無法切換 provider。

## v1.6.28
- 華南銀行 sync：connect 保存 `homeUrl`；sync 先 bootstrap 再查詢；InqMain 直開／帳號 select 比對；查詢完成須見明細列或「查無資料」（不再誤判表單頁）；模擬器 live 煙測 `addedCount>0`。

## v1.6.26
- 銀行同步：華南／第一銀行雙 provider 文案與建立精靈提示；新增 `HuaNanConnectSyncInstrumentedTest`（`-e` 憑證 live 煙測）。

## v1.6.24
- 第一銀行 sync：AMA／010103 明細頁外幣區「Information not found」不再誤判全頁無資料；innerText／未加逗號金額（如 900）可解析；instrumented sync 逾時 6 分鐘。

## v1.6.22
- 第一銀行 sync：金如意／010103 直查與表單重放補齊 `acctNoTmp`／`acctNo`／`accNo`／`ccd=00`／`fundFlag=1`（對齊第 e 個網 iframe 查詢字串）。

## v1.6.21
- 第一銀行 sync：對齊 `form1`／`contract()` 流程（`dateCheck`／`checkdatescope`／`oneclick` 後 `form1.submit`）；交易頁 URL 帶起迄日；HTTP／WebView POST 分離 action query；英文「Information not found」視為無資料；instrumented lookback 120 日。

## v1.6.19
- 第一銀行 sync：對齊 Node 後端以 GET `010103.html?acnt&txnStart&txnEnd` 直查明細；表單 HTTP 重放預設 GET、精簡 POST 欄位；收緊結果 HTML 判斷（排除起迄摘要列）；intercept／重放 HTML 可解析 `CnbTable` 列。

## v1.6.18
- 第一銀行 sync：修正交易 XHR 攔截誤匹配 `jquery.js`（`query` 子字串）導致 WebView 腳本失效；帳戶 discover（`#generalACNT`／frame 入口）、010103 查詢與 datepicker 提交流程強化；新增 connect+sync 儀表測試與 intercept 單元測試（sync 交易列仍待 datepicker／POST 重放完成）。

## v1.6.16
- 第一銀行 connect：登入後導向帳戶總覽 iframe（acntReviewAll／0101），強化帳號 discover；模擬器實測 connect 成功。

## v1.6.14
- 銀行同步恢復第一銀行（`first_bank_tw`）：Android WebView 自動化、設定精靈與驗證碼半自動；修正 WebView 背景執行緒攔截、驗證碼 OCR（英數）與登入後 JS 等待。

## v1.6.13
- 請款單 PDF：首頁三欄摘要（淨額／已入帳／剩餘未收）、入帳紀錄表；部分請款時項目改列請款／已請款／剩餘，續頁附金額摘要。

## v1.6.12
- 請款單：入帳中（部分入帳）可直接編輯；儲存時自動撤銷已入帳紀錄並回草稿，須重新入帳。

## v1.6.11
- 請款單：修正「入帳中」（已核准且已有部分入帳）按「還原請款」失敗；還原時先撤銷入帳副作用再回草稿，不再被 approved→draft 狀態機擋住。

## v1.6.10
- 請款單：修正「已標完成但未實際入帳」或僅有零額入帳列時仍無法編輯；編輯判定改以實際入帳金額為準，儲存時自動清掉卡住的 paid 狀態與幽靈入帳列。

## v1.6.9
- 請款單：尚未入帳前可再次編輯（含入帳失敗後卡在「已核准」的單）；入帳狀態推進改與入帳同一交易，避免未入帳卻無法編輯。

## v1.6.8
- 預算設定：日池子分類與池列統一三欄 stat（MoneyText）、標籤 chip 與左側階層線，移除舊 footer 雙欄樣式。

## v1.6.7
- 預算設定：日池列「池日額」改顯示每日設定值，不再誤顯示整期總額（日額×天數）。

## v1.6.4
- 背景作業：新增 idle 排程佇列，App 回前景時銀行／載具／Drive／共用帳本同步改串流執行並讓出主執行緒，減少同步進行中整體卡頓。
- 載具 Android：WebView 等 onPageFinished 後再探測登入欄；client 先 attach；含 #submitBtn；Activity 逾時 180s。

## v1.6.3
- 載具 Android：對齊後端 Cloudflare 等待（偵測 Just a moment、點「手機條碼」分頁、反 webdriver 注入、等待 60s）；真 CF 逾時與 portal 改版分開錯誤碼；設定頁三語提示。

## v1.6.2
- 載具驗證碼 OCR：修正 CaptchaSolver 強制 4× 放大導致財政部 150×40 圖糊掉、Tesseract 常無 4 字結果；寬短圖加原生 scale variant、英數信心門檻 45、PSM block。

## v1.6.1
- 載具同步（Android）：查詢階段自動填日期並送出；以 fetch/XHR hook 攔截發票 JSON（修正只記 URL 導致 0 筆）；登入補 captcha token hidden 欄位。
- 後端載具 scrape：deploy postinstall 同步安裝 playwright-cli Chromium（修正 Web fallback「瀏覽器未安裝」）。

## v1.5.94
- 首頁「當日可用」：共用池 spentBefore 改為整期 `spentByCategoryDayRows`（與預算頁同口徑），維持每日配額制 `floor((periodBudget-spentBeforeToday)/remainingDays)`，修正誤算成整期預算÷剩餘天數。

## v1.5.93
- 信用卡完善：帳單詳情、編輯／封存／**刪除卡片**、還款 FIFO 預覽、繳款本地提醒、分析利用率、交易詳情跳帳期。

## v1.5.92
- CI：Play 上架 workflow Ruby 3.3（修復 fastlane excon 與 Ruby 3.2 不相容導致內測未上傳）。

## v1.5.91
- Play 同步發版（文件／Wiki 網址更新；App 行為同 v1.5.90）。

## v1.5.90
- 分析頁「帳戶」總額／收入／支出切換：記住上次選取（localStorage）。

## v1.5.89
- 產品線回復 v1.5.83 基底（月曆 v1.5.75 線框；不含 v1.5.84–88 設定 de-card／hub Habitat／chevron 修復）。
- 首頁現代版預算摘要：月均／當日可用切換滑動指示條（依按鈕實際寬度、原尺寸）。

## v1.5.83
- 月曆 UI 回復 v1.5.75 線框圓角日格（交易／預算）；移除 v1.5.76–82 十字格實驗。換月 grid／星期列分離動畫不變。

## v1.5.82
- 月曆十字格驗收修復：scoped 不再蓋 gap／圓角框；改 inset 內格線（外圈無框、Retina 0.5px）；選中用 outline。

## v1.5.81
- 月曆十字格線再細：間隙 0.33px、格線色約 14%／Modern 9% border mix。

## v1.5.80
- 月曆十字格外緣圓角（shell clip + 四角格圓滑；Modern 14px）。

## v1.5.79
- 月曆十字格線改 0.5px 間隙、格線色更淡（Modern 約 18% border mix）。

## v1.5.78
- 月曆十字格：1px 格線交叉、底與頁面 `--bg` 融合；移除外框／漸層／星期小卡片邊線。

## v1.5.77
- 月曆：星期列獨立於格線區（七格圓角 strip）；日期十字框格區改漸層現代底。

## v1.5.76
- 交易／預算月曆改「十字框格」：週列與日期格共用外框與格線交叉，選中日期用內嵌描邊高亮（非一格一圓角塊）。

## v1.5.74
- 會員方案對比：改「功能詳細比較」四欄矩陣（免費／Premium／永久版），✓／—／限额文字，圓角深色底、無 Excel 格線。

## v1.5.72
- 交易月曆換月：僅星期列＋日期格炫覽，`month-head`（‹ 標題 ›）固定不動。

## v1.5.70
- 交易月曆：換日僅下方「當日交易」區塊橫向過場；換月僅上方月曆 grid 過場（分離 PeriodContentTransition）。

## v1.5.68
- Modern UI flat pass 2：交易／預算線框月曆、期間 segmented、RangePicker 線格、信用卡 switch、會員方案非表格式對照、settings-subpage／請款報銷頂層 card 扁平。

## v1.5.66
- 期間切換動畫改為全寬橫向炫覽：步進下一期／較新日期為右→左，上一期／較舊日期為左→右；picker／回當期仍為淡入淡出。

## v1.5.65
- 切換期間／日期：首頁、分析、預算、日曆在換月／換日／發薪期步進時，主內容區以 slide＋fade（`PeriodContentTransition`）整體過場；picker／回本期用淡入淡出。

## v1.5.63
- 修復部分頁面返回 chevron 無反應：`goBackOrFallback` 在 `router.back()` 無效時改走 `backTo`／fallback；圖示選擇器補返回鈕；交易搜尋／日曆加回首頁返回。

## v1.5.62
- 首頁交易列表 icon 與資產頁帳戶 icon 統一為 `--habitat-page-icon`（主題 `--primary-soft` 琥珀色）；排除計入資產的帳戶仍維持 muted。

## v1.5.61
- 預算頁（現代 layout）：頂層與分類列表改扁平 flow，去掉嵌套卡片框。
- 日池子分類進度條百分比改為「佔日池已用」比例（各子項已用 ÷ 池內總已用），不再對整期池預算算占比。

## v1.5.60
- 登入 refresh：cookie 輪替成功且回應未帶 refresh_token 時，不再保留舊的 Android native 備份 token，避免 fallback 重送已 rotate 的 token 觸發「Refresh token 已重複使用」。

## v1.5.59
- 首頁預算卡「月均／當日可用」切換會記住選擇（localStorage）；傳統／現代首頁共用同一狀態。

## v1.5.57
- UI 動效：Bottom Sheet 展開 appear + nested 層深度；請款／報銷列表 TransitionGroup 進出；BottomNav 選中 tab pop；Toast 進出對稱；預算圓餅百分比過渡。

## v1.5.56
- Bottom Sheet 全整：InputBottomSheet 加 drag handle、高度分級、sticky footer、icon 關閉與 nested 層；Modern 扁平 overlay 樣式。
- 新增請款／編輯請款：共用 ClaimSheetDraftForm（摘要列、分段 tab、列式項目）；手動項改子 sheet 編輯；footer 顯示無法建立原因。

## v1.5.55
- 分析頁顯示優化：證券區標題與筆數同一列、指標改列式對齊（標籤左／金額右）；帳戶等區塊 header 不再因 100% 寬換行；窄屏圖表 pair 改單欄。

## v1.5.54
- 分析頁 modern 去區塊化：證券三指標、預算卡、持倉列、長條明細改扁平分隔（無嵌套 bordered 小卡）。

## v1.5.53
- 分析圖表：移除「圓餅圖／長條圖」小標與圓餅圖例列表；保留圓環圖與右側長條明細。

## v1.5.52
- 分析頁：還原圓餅／長條／時間軸圖表與點選鑽取；僅移除外層 pie-panel／bar-panel 卡片框（扁平 flow）。

## v1.5.51
- 分析頁（v1.5.52 修正）：誤删圖表功能已還原，改為只扁平化區塊樣式。
- 會員登入：cookie 模式 refresh 以 HttpOnly cookie 為準，Android localStorage 備份 token 不再覆蓋 cookie，降低「refresh token 已重複使用」誤觸 family 註銷。

## v1.5.50
- 帳號登入頁：登入／註冊 segment 以 `primary`+`active` 顯示目前模式（modern Habitat 選取色）；補 `aria-selected` 與 testid。

## v1.5.49
- 支援幣別旁顯示國旗 emoji：幣別選單（CustomSelect）、匯率預覽列表、帳戶詳情幣別列。

## v1.5.48
- 初始化／導覽頁對齊現代 Habitat：`/welcome` 與 `/welcome/intro` 改 flow 區塊 + 大標題 shell，移除外層 card 與導覽頁漸層光暈。

## v1.5.47
- 介面風格預設現代：`index.html` 首屏即 `data-ui-layout=modern`；個人化選項「現代」排前（已選傳統者不強制改）。

## v1.5.46
- 管理入口統一 icon：資產 tab toolbar 改齒輪（對齊預算／分析）；母分類／資產群組列用 `habitat-manage-btn`（僅 icon + aria-label/title）。

## v1.5.44
- Modern 子頁／功能列表：共用 `habitat-flow-section` + CSS 扁平化 card（基準頁不動）；借貸／報銷／請款／存錢筒等 10 列表頁已換 markup。

## v1.5.43
- 全站返回統一：左側 icon（chevron + `back-btn` 40×40），無障礙用 `common.back`；Habitat `back-to`／`#back` 槽位。

## v1.5.42
- 資產頁 IA 對齊分析頁：`assets-flow-hero`（總資產 strip + 可支配／負債 split）與 `assets-flow-section` 列分隔。

## v1.5.41
- 設定列表：分隔線改貼在每列底部（含區段最後一列）；移除區段 border-top，標題不再被頂線切到。

## v1.5.40
- 資產頁：移除外層／群組大框；摘要、鑽取、群組標題、帳戶列改各自獨立卡片。

## v1.5.39
- 功能頁「一般功能」改雙欄圖示方塊；「進階功能」維持單欄列表。

## v1.5.38
- 資產頁：改為 Habitat 區塊（金庫一島、每群組一框、帳戶列內分隔），非舊版 card 堆疊。

## v1.5.37
- 設定主頁：帳號／帳本與記帳／資料與備份／介面與安全／會員與關於各區加 muted 小標題。

## v1.5.36
- 資產頁：恢復金庫／帳戶區外層 panel 與帳戶列、鑽取列表邊框（modern 仍 Habitat 圓角、無重陰影）。

## v1.5.35
- 設定主頁：帳號列與設定清單移除外層 card 色島，改 flow 分隔線列表（保留 desc 小字）。

## v1.5.34
- 首頁交易紀錄：移除外層 card／每筆方塊，改 flow 標題 + 日期分隔 + 列分隔線；分頁改文字按鈕。

## v1.5.33
- 資產頁：金庫摘要與資產帳號移除外層 card／pill 區塊，改 flow 分隔線 + 扁平帳號列。

## v1.5.32
- 功能頁：進階恢復常駐顯示；移除外層 card 與進階色島區塊，改列表分隔線樣式。

## v1.5.31
- 帳本載入後預先 warm 首頁交易 feed 與分析（當月）；分析頁可先用快取再背景更新；首頁已 warm 時略過重複載入。

## v1.5.30
- Modern：全站標題下副標（habitat kicker／panel-kicker）不渲染或隱藏；含 %／金額等資料的小字（如已用 72%）保留。

## v1.5.29
- Modern 版面：僅隱藏標題列下方 Habitat 副標（kicker）；頁內說明／meta 小字保留。

## v1.5.28
- 恢復 modern 各頁 Habitat 副標（kicker）顯示。
- 新增共用 `PeriodChrome`（首頁／分析：箭頭 + 點標題開 sheet 調期間）。
- 分析頁改 flow 區塊（去外層 card）；功能頁「進階」預設收合。

## v1.5.27
- 現代版面：各頁 Habitat 副標（kicker 小字）隱藏；帳本切換改 Daak 式純文字＋▾（無邊框／底色）；資產頁帳本改至標題列 toolbar。

## v1.5.26
- 首頁：移除「調整期間」按鈕（點期間標題開 sheet）；帳本切換改到標題列右側 toolbar。

## v1.5.24
- 現代首頁 Finch 向重設（階段 1）：預算／收支／資產／信用卡合併為 `HomeModernOverview` hero + 列表；期間 tab 改 bottom sheet「調整期間」；保留 FAB 與交易 feed。

## v1.5.22
- 首頁／分析／資產／歡迎／導覽改為 `HabitatPageShell`，與全站外觀一致；覆蓋率測試改為除嵌入子頁外皆須套殼。

## v1.5.20
- 全站 Habitat 補齊：記帳全螢幕、交易編輯、分析報表匯出、電子發票精靈改 `HabitatPageShell`；歡迎／導覽頁接 global 色島；新增 `habitat-page-coverage` 防漏網。
- 資產金庫改 vault drill 列表；Playwright／node 測試對齊 Habitat `data-testid`（證券、信用卡、Wear 等）。

## v1.5.19
- 現代 layout 資產簡表：修正全域 Habitat 誤把 `.page-container .vault-drill-list` margin 清零，導致「可支配／負債」與借出列表之間間距消失；改以資產卡 grid gap 保留空隙。

## v1.5.18
- 現代 layout（Habitat）批次套用：功能子頁（請款／報銷／借貸／訂閱／信用卡／證券／存錢罐／帳戶管理等）與設定子頁改共用 `HabitatPageShell`（pill／drill-list／文字返回）；補齊三語 `habitat_hello` 與 shell 標題 key；管理員平台一併套殼。

## v1.5.17
- 官網網頁測試版（`/app/`）修復 jeep-sqlite WASM 路徑：改設定 Stencil `wasmpath`／`wasmPath`，不再誤用 `wasm-path` 而請求 `/assets/sql-wasm.wasm` 404、卡在「資料載入中…」。

## v1.5.16
- 現代 layout 全站底層：共用 `HabitatPageShell`、全域 pill 分段／色島卡片；功能、設定、預算、搜尋、日曆、借貸清單等主入口已套用（子頁與傳統 layout 不受影響）。

## v1.5.15
- 記帳頁模式切換改 pill 堆疊（與首頁期間 tab 同語言）；連同 v1.5.14 分析／資產 Habitat 重設一併上 Play 內部測試。

## v1.5.13
- 資料管理匯入／還原 toast 的多本帳本與完整性提示改走 i18n；日文借貸例句「帰還」改為「返済」。

## v1.5.12
- 借貸、報銷、帳戶、交易搜尋與相關 UI 錯誤改走正式 i18n key（zh-TW／en／ja），不再只靠繁中原文與 runtime DOM 對照。

## v1.5.11
- 總預算分類表與預算設定清單的共用日池子項補上已用百分比進度條（佔上層日池），總額／剩餘仍不列入計算。

## v1.5.10
- 共用日池子項顯示該分類整期已用；總額與剩餘仍不列入計算，避免和上層日池重複。

## v1.5.9
- 功能列表「預算設定」補回 sliders 圖示：該 icon 先前未註冊進 FontAwesome library，會畫成空框。

## v1.5.8
- 同一張請款單可分次入帳，每次依本次金額 FIFO 回寫項目與來源，不必一次收完。

## v1.5.7
- 記帳計算機倒退鍵不再套用頁面返回 chevron，格子比例與數字鍵一致。

## v1.5.6
- 新增記帳頁（快速新增／AI／問答）顯示與首頁相同的品牌頂欄（logo + StrawMoneyBook）；BottomNav 仍隱藏，避免擋住計算機。

## v1.5.5
- 首頁問候與帳本切換收成一組；預算簡表拿掉金洗背景，改用一般卡片底，圓環與數字不變。

## v1.5.3
- 首頁期間改成頁面 chrome（大標＋箭頭＋pill），預算簡表上移到收支卡上面；FAB 仍記住上次記帳模式，快速新增改常駐鍵盤（再記／完成在鍵盤列）。

## v1.5.2
- 預算顯示與設定拆開：`/budget` 用月曆看每日預算支出與分類總表（含 Icon），設定改到 `/budget/settings`。發薪週期月曆會淡化本期以外的日子。

## v1.5.1
- 對齊已移除的第一銀行合約自檢：runner／測試不再 import 缺失腳本，排程合約檢查只跑載具 portal。
- CI：frontend Node 與 Android SDK 分開；Setup Android SDK 不再安裝已廢棄 `tools`；銀行 Playwright 會安裝 Chromium；發薪週期 source contract 改查 `BudgetDailyStatsTable`。
- Capacitor Android／core／cli 升到 8.5.3（GHSA-rvm3-566m-v7fv）；Vue 升到 3.5.44（GHSA-g2v6-rqmx-r4w6）；nodemailer 升到 10.x；`tar` override 到 7.5.22。
- 遠端銀行 scrape smoke 改預期 501 `provider_not_supported`。
- 還原 `release-notes.pending.md` 歷史；`notes:clear` 只清 pending、不得砍 archive。

## v1.5.0
- 記帳成功（AI 自動儲存／手動快速新增／問答記帳）一律返回首頁並還原離開前捲動，不再導向交易編輯頁，也不再可能停在功能頁。
- 傳統／現代雙介面；現代改 Straw Habitat 生活色域。
- 預算支援發薪週期切換、共同池滾動日均與本期逐日統計。
- 華南銀行同步與電子發票載具同步改 Android 原生模組化路徑。
- Drive／JSON 還原閘門強化，避免不可匯入備份清空本機資料。
- 分析分類明細改 SQL 彙總；Error Log 必帶錯誤碼。

## v1.4.23
- AI／手動記帳共用寫入：未輸入金額前端攔截、信用卡／關帳／應計錯誤改可讀文案；AI 成功後保留交易 ID 導向編輯頁，不再清掉後誤以為沒存入；記帳頁載入帳戶／分類、儲存列避開系統導覽列。**Play 須更新 AAB/APK**。

## v1.4.22
- 快速記帳：未輸入金額（仍為 0 且無附加項目）時前端即提示，避免 Play 版按儲存只出「新增失敗」；金額計算機在 0 元時視覺提示；信用卡／關帳帳單等後端錯誤改為可讀 i18n；問答記帳共用 `bookkeeping-submit-error`。
- 預算頁：本期逐日預算／已花／差額與累計表（`BudgetDailyStatsTable`，含滾動共同池日均）。
- 華南銀行同步：InqMain 帳號 href 探測、交易表依表頭解析民國日期與支出／存入欄。**Play 安裝版須更新 AAB/APK 才含記帳與華南原生修復**。

## v1.4.21
- Drive 還原：匯入 gate 補齊 migration 046 銀行同步欄位；預覽失敗時顯示具體 gate 原因（非僅通用文案）。**Play 安裝版須更新 AAB 才含修復**（Web 版隨 `/app/` 部署）。

## v1.4.20
- Drive／JSON 匯入 gate：`budget_containers.surplus_mode` 納入備份 schema 合約，含 v1.4.19+ 共同池滾動日均備份可還原，不再誤判「不存在的欄位」而中止。

## v1.4.19
- 共同預算池滾動日均：月池／日池今日可花 = 剩餘 ÷ 剩餘天數；超支縮減後續日均、有剩加回池。池設定可選「滾動回池」或「轉存錢罐」（互斥）。
- 華南銀行同步 H2 凍合約：明細入口改 `InqMain`／「明細」、表單用 `#acct1`+`inqtype`+民國年 select、`doSubmit()`；超過 3 個月自動切窗；跨 frame 解析交易表並略過表單控制表。
- Error Log 必帶 error code：本機 buffer／上傳 payload 經 `resolveErrorLogCode`（顯式碼 → taxonomy → 來源 fallback）保證非空；Debug 頁一律顯示錯誤碼；後端 `/api/client-logs` 缺碼預設 `unknown_error`。

## v1.4.15
- 載具同步模組化重建（smb307）：Android 權威路徑恢復 WebView 原生 Java；`CarrierSyncOrchestrator` / `CarrierProviderRegistry` / `NatGovEInvoiceProvider`（`providers/natgov` 分包）；Activity/Plugin 經 orchestrator 分派；captcha OCR 共用 `CaptchaSolver.validateCaptchaCandidate` + 半自動 UI；Web 保留 scrape fallback。
- 載具同步 Playwright 正式流程（smb307 驗收補齊）：憑證→sync→captcha 半自動→待審核→import ledger（對齊 smb306 銀行 sync 核准標準）；Web preview 經 orchestrator test fixtures 走真實 service+DB 路徑；import 修正 `origin_type=import` 以通過 transactions CHECK。

## v1.4.14
- 銀行同步驗收補齊（smb306）：Playwright 改走真實 UI（建立連線表單→帳戶對應→手動同步→待匯入勾選匯入→交易搜尋 ledger）；`BankAutomationRuntime` 於 connect 先 `markSuccess` 再 snapshot、sync 進入 `SYNCING_TRANSACTIONS`、captcha/abort 同一狀態機；移除 DebugTrace 第一銀行殘留診斷文案。
- 銀行同步 Playwright 預覽治本：預設埠改 4226、佔用即失敗，避免掛到殘留／外國 `vite preview` 造成「hua nan provider required」假陰性。

## v1.4.9
- Playwright ui-layout：session 被 reaper 關閉時以 `lastOpenedUrl` reopen 重試，不再於 reopen 中途跑 onboarding（避免 welcome 假失敗）。

## v1.4.12（pending — smb306）
- 銀行同步模組化恢復（僅華南）：`BankAutomationRuntime` Phase 狀態機、`providers/huanan` 分包、H1 結構錨點、PARTIAL watermark 治本、Captcha JVM 真 OCR、Playwright 正式 connect→map→sync→import（含 ledger）、文件／i18n 移除第一銀行產品面。

## v1.4.7
- 分析分類明細「全部」改 SQL 依分類／附加項目載入列資料與類型合計，不再 `listAllTransactionsChunked` 後在主執行緒篩選。
- 啟動鏈 FontAwesome 改獨立 `fa-icon-registry` 動態註冊，`main.js` 不再靜態 import 全量 icon。
- 恢復模組化銀行同步（僅華南、不含第一銀行）：provider-agnostic `CaptchaSolver` / `BankSyncContract`、功能頁進階入口、Playwright 與 Node 測試。

## v1.4.6
- 現代 Habitat 視覺重做：拿掉金漆滿版按鈕、泥色卡片與底欄光暈；改色島層次、柔和選取態與功能牆磁磚。傳統 Apple HIG 不變。

## v1.4.5
- 恢復傳統／現代雙介面風格：傳統維持現行 Apple HIG 清單分組；現代改為 Straw Habitat 生活色域（圓滑色島、分區色彩、A/B/C/D 主題全留）。5 tab、FAB、首頁區塊不刪。

## v1.4.4
- 修復會員登入「已過期／需重新登入」：refresh 已 rotate 但客戶端逾時時，60 秒內重放舊 token 改走 family head 再續發，不再誤判 reuse；grace 外真 reuse 會先 commit family revoke 再丟錯（避免 SQLite throw 回滾）。前端忽略過期的 refresh 回應。

## v1.4.2
- 全螢幕記帳頁（快速新增／AI／問答）與其他 hideAppChrome 頁恢復與一般頁等價的頂部 status-bar／safe-area 預留；BottomNav 與品牌頂欄仍隱藏。

## v1.4.1
- 全產品優化方案與官方 Wiki（https://strawcoding.github.io/StrawMoneyBookWiki/ Operations）；分析頁改 SQL 彙總避免「全部」全量載入；預算頁本體可切換曆月／發薪週期；長表單隱藏 BottomNav；載具 API 設定不再因 PROD／native 假陽性；銀行同步 Playwright 納入 CI；交易列表啟用 content-visibility 虛擬化。
