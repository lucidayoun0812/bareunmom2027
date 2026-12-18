/* =========================================================
   다국어 (한국어 · English · 日本語)
   - 페이지의 <html lang="…"> 값으로 언어를 정합니다. (ko 기본)
   - BM_T("한국어 문장") → 현재 언어의 번역. 번역이 없으면 한국어 그대로.
   - {n} 같은 자리표시는 BM_T(문장, { n: 3 }) 처럼 채웁니다.
   - 날짜 표기는 BM_FMT 를 씁니다.
   ========================================================= */
(() => {
  "use strict";
  const lang = (document.documentElement.lang || "ko").slice(0, 2);
  const DICT = {
    en: {
      // 공통
      "메뉴 열기": "Open menu",
      "메뉴 닫기": "Close menu",
      "{n}번 사진": "Photo {n}",
      // 진료 상태 (홈 · 오시는 길)
      "오늘은 휴무입니다.": "We are closed today.",
      "오늘은 09:00에 진료를 시작합니다.": "Opening today at 09:00.",
      "지금 진료 중입니다 · 접수마감 12:30": "Open now · Last check-in 12:30",
      "지금 진료 중입니다 · 접수마감 18:00": "Open now · Last check-in 18:00",
      "지금은 점심시간입니다 · 14:00 진료 재개": "Lunch break · Reopening at 14:00",
      "오늘 진료가 종료되었습니다.": "We are closed for today.",
      // 공지사항
      "고정": "Pinned",
      "새 글": "New",
      "휴진": "Closure",
      "진료시간": "Hours",
      "안내": "Notice",
      // 예약
      "예약 불가": "unavailable",
      "휴무": "closed",
      "예약 가능 시간을 확인하고 있습니다.": "Checking available times…",
      "시간을 불러오지 못했습니다. 잠시 후 다시 시도하시거나 전화로 문의해 주세요.": "We couldn't load the times. Please try again shortly or call us.",
      "오전": "Morning",
      "오후": "Afternoon",
      "이 날은 남은 시간이 없습니다. 다른 날짜를 선택해 주세요.": "No times are left on this day. Please choose another date.",
      "날짜와 시간을 선택해 주세요.": "Please choose a date and time.",
      "· 시간을 선택해 주세요": "· Please choose a time",
      "예약 날짜와 시간을 선택해 주세요.": "Please choose a date and time for your visit.",
      "이름을 입력해 주세요.": "Please enter your name.",
      "휴대폰 번호를 정확히 입력해 주세요. (예: 010-1234-5678)": "Please enter a valid Korean mobile number (e.g. 010-1234-5678).",
      "개인정보 수집 · 이용에 동의해 주셔야 예약 요청을 보낼 수 있습니다.": "Please agree to the collection and use of personal information to send your request.",
      "보내는 중": "Sending…",
      "예약 요청 보내기": "Send request",
      "방금 다른 분이 같은 시간을 예약했습니다. 다른 시간을 선택해 주세요.": "Someone just booked this time. Please choose another time.",
      "같은 번호로 이미 여러 건의 예약이 접수되어 있습니다. 추가 예약 · 변경은 전화(043-238-3328)로 부탁드립니다.": "Several requests have already been made with this number. For more bookings or changes, please call +82-43-238-3328.",
      "선택하신 시간은 예약할 수 없습니다. 다른 시간을 선택해 주세요.": "This time can't be booked. Please choose another time.",
      "예약 요청을 보내지 못했습니다. 잠시 후 다시 시도하시거나 전화로 예약해 주세요.": "We couldn't send your request. Please try again shortly or book by phone.",
      "초진": "First visit",
      "재진": "Return visit",
      "먼저 날짜를 선택해 주세요.": "Please choose a date first.",
    },
    ja: {
      "메뉴 열기": "メニューを開く",
      "메뉴 닫기": "メニューを閉じる",
      "{n}번 사진": "写真 {n}",
      "오늘은 휴무입니다.": "本日は休診日です。",
      "오늘은 09:00에 진료를 시작합니다.": "本日は 09:00 から診療します。",
      "지금 진료 중입니다 · 접수마감 12:30": "ただいま診療中 · 受付終了 12:30",
      "지금 진료 중입니다 · 접수마감 18:00": "ただいま診療中 · 受付終了 18:00",
      "지금은 점심시간입니다 · 14:00 진료 재개": "昼休み中 · 14:00 から診療再開",
      "오늘 진료가 종료되었습니다.": "本日の診療は終了しました。",
      "고정": "固定",
      "새 글": "新着",
      "휴진": "休診",
      "진료시간": "診療時間",
      "안내": "お知らせ",
      "예약 불가": "予約不可",
      "휴무": "休診",
      "예약 가능 시간을 확인하고 있습니다.": "空き時間を確認しています…",
      "시간을 불러오지 못했습니다. 잠시 후 다시 시도하시거나 전화로 문의해 주세요.": "時間を読み込めませんでした。しばらくしてからもう一度お試しいただくか、お電話でお問い合わせください。",
      "오전": "午前",
      "오후": "午後",
      "이 날은 남은 시간이 없습니다. 다른 날짜를 선택해 주세요.": "この日は空きがありません。別の日をお選びください。",
      "날짜와 시간을 선택해 주세요.": "日付と時間をお選びください。",
      "· 시간을 선택해 주세요": "· 時間をお選びください",
      "예약 날짜와 시간을 선택해 주세요.": "ご希望の日付と時間をお選びください。",
      "이름을 입력해 주세요.": "お名前を入力してください。",
      "휴대폰 번호를 정확히 입력해 주세요. (예: 010-1234-5678)": "韓国の携帯電話番号を正しく入力してください。(例: 010-1234-5678)",
      "개인정보 수집 · 이용에 동의해 주셔야 예약 요청을 보낼 수 있습니다.": "予約リクエストを送るには、個人情報の収集・利用への同意が必要です。",
      "보내는 중": "送信中…",
      "예약 요청 보내기": "予約リクエストを送る",
      "방금 다른 분이 같은 시간을 예약했습니다. 다른 시간을 선택해 주세요.": "たった今、同じ時間に別の予約が入りました。別の時間をお選びください。",
      "같은 번호로 이미 여러 건의 예약이 접수되어 있습니다. 추가 예약 · 변경은 전화(043-238-3328)로 부탁드립니다.": "同じ番号ですでに複数の予約を受け付けています。追加・変更はお電話(+82-43-238-3328)でお願いします。",
      "선택하신 시간은 예약할 수 없습니다. 다른 시간을 선택해 주세요.": "選択された時間は予約できません。別の時間をお選びください。",
      "예약 요청을 보내지 못했습니다. 잠시 후 다시 시도하시거나 전화로 예약해 주세요.": "予約リクエストを送信できませんでした。しばらくしてからもう一度お試しいただくか、お電話でご予約ください。",
      "초진": "初診",
      "재진": "再診",
      "먼저 날짜를 선택해 주세요.": "先に日付をお選びください。",
    },
  };

  const T = (ko, vars) => {
    let s = (DICT[lang] && DICT[lang][ko]) || ko;
    if (vars) for (const k in vars) s = s.split(`{${k}}`).join(vars[k]);
    return s;
  };

  const DOW = {
    ko: ["일", "월", "화", "수", "목", "금", "토"],
    en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    ja: ["日", "月", "火", "水", "木", "金", "土"],
  };
  const DOW_LONG = {
    ko: ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"],
    en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    ja: ["日曜日", "月曜日", "火曜日", "水曜日", "木曜日", "金曜日", "土曜日"],
  };
  const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const L = DOW[lang] ? lang : "ko";

  const FMT = {
    // 2026년 12월
    month: (y, m) => L === "en" ? `${MON[m - 1]} ${y}` : L === "ja" ? `${y}年${m}月` : `${y}년 ${m}월`,
    // 12월 21일 월요일 (달력 버튼 읽어 주기용)
    dayLong: (m, d, w) => L === "en" ? `${DOW_LONG.en[w]}, ${MON[m - 1]} ${d}` : L === "ja" ? `${m}月${d}日 ${DOW_LONG.ja[w]}` : `${m}월 ${d}일 ${DOW_LONG.ko[w]}`,
    // 2026년 12월 21일 (월)
    date: (y, m, d, w) => L === "en" ? `${DOW.en[w]}, ${MON[m - 1]} ${d}, ${y}` : L === "ja" ? `${y}年${m}月${d}日 (${DOW.ja[w]})` : `${y}년 ${m}월 ${d}일 (${DOW.ko[w]})`,
  };

  window.BM_LANG = L;
  window.BM_T = T;
  FMT.dow = DOW[L];                 // 달력 요일 머리글
  window.BM_FMT = FMT;
})();
