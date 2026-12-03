// 實驗設定。正式施測前請檢查每一項。
window.CONFIG = {
  // Google Apps Script 網頁應用程式的網址（見 README）。留空 = 測試模式，資料不上傳。
  ENDPOINT: 'https://script.google.com/macros/s/AKfycbxP_nOo3P8_DiLi72DP-uOZke74O1HCurBU4vE7M-tRL9H88AOZTzHzYytw1Lb99NVA/exec',

  // 虛構 app 名稱
  APP_NAME: '好鄰付',

  // 首頁載入後，付款碼按鈕延遲多久才能點（毫秒），所有回合相同。
  // 這是廣告的最短曝光時間。前測後依再認分數調整，正式施測開始後不可再改。
  BUTTON_DELAY_MS: 1000,

  // 支付密碼。只在開頭的說明頁告知一次，受試者須自行記住；輸入錯誤要重輸，連錯 3 次才顯示提示。
  PIN: '2580',

  // 進入 app 時啟動畫面顯示多久（毫秒）
  SPLASH_MS: 500,

  // 事後說明頁顯示的聯絡方式
  CONTACT: 'henrylee0324@gmail.com',

  // 8 個虛構商品。rel: true 為與超市結帳相關的商品（超市會賣），false 為無關的商品（3C 配件）。
  // 每位受試者在每一類各隨機看到 2 個，另外 2 個當再認干擾項。兩類的價格一一對應。
  // img 為廣告橫幅使用的商品照片；沒有 img 時改顯示 icon。
  PRODUCTS: [
    { id: 'p1', rel: true, brand: '朗晴', name: '洗衣精', icon: '🧴', price: 199, img: 'img/p1.jpg' },
    { id: 'p3', rel: true, brand: '晨焙', name: '濾掛咖啡', icon: '☕', price: 179, img: 'img/p3.jpg' },
    { id: 'p4', rel: true, brand: '禾田屋', name: '燕麥餅乾', icon: '🍪', price: 169, img: 'img/p4.jpg' },
    { id: 'p8', rel: true, brand: '脆樂', name: '綜合堅果', icon: '🥜', price: 229, img: 'img/p8.jpg' },
    { id: 'q1', rel: false, brand: '立方', name: '手機保護殼', icon: '📱', price: 199, img: 'img/q1.jpg' },
    { id: 'q2', rel: false, brand: '木星', name: '快充傳輸線', icon: '🔌', price: 179, img: 'img/q2.jpg' },
    { id: 'q4', rel: false, brand: '方舟', name: '螢幕保護貼', icon: '🔲', price: 169, img: 'img/q4.jpg' },
    { id: 'q3', rel: false, brand: '月光', name: '無線滑鼠', icon: '🖱️', price: 229, img: 'img/q3.jpg' }
  ],

  // 練習回合的填充廣告（不計分、不出現在再認題）
  FILLER_AD: { id: 'filler', brand: '泉語', name: '礦泉水', icon: '💧', price: 99, img: 'img/filler.jpg' },

  // 購物情境：第 1 個用於練習，其餘 4 個用於正式回合。list 為自助結帳要掃描的商品 [圖示, 品名, 價格]，
  // 價格總和須等於 amount。這些商品不可與上面的廣告商品重複，否則會污染再認測驗。
  SCENARIOS: [
    { amount: 35, list: [['🍙', '御飯糰', 35]] },
    { amount: 135, list: [['🥛', '鮮乳', 92], ['🍞', '吐司', 43]] },
    { amount: 162, list: [['🥚', '雞蛋一盒', 97], ['🥬', '青菜', 65]] },
    { amount: 98, list: [['🍜', '泡麵', 28], ['🍜', '泡麵', 28], ['🥤', '汽水', 42]] },
    { amount: 247, list: [['🍎', '蘋果一袋', 158], ['🥣', '優格', 89]] }
  ]
};
