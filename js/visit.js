/* 오시는 길 — 오늘 진료 상태 (서울 시간 기준) */
(() => {
  const T = window.BM_T || ((s, v) => { if (v) for (const k in v) s = s.split("{" + k + "}").join(v[k]); return s; });
  const status = document.getElementById("today-status");
  if (!status) return;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul", weekday: "short", hour: "2-digit", minute: "2-digit", month: "2-digit", day: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date()).reduce((o, p) => ((o[p.type] = p.value), o), {});
  const dayIdx = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday);
  const mins = Number(parts.hour) * 60 + Number(parts.minute);
  const md = `${parts.month}-${parts.day}`;
  const holiday = md === "12-25" || md === "01-01";
  document.querySelectorAll(".hours tr[data-day]").forEach((tr) => {
    const d = tr.dataset.day;
    const hit = d === "1-5" ? dayIdx >= 1 && dayIdx <= 5 : Number(d) === dayIdx;
    tr.classList.toggle("is-today", hit && !holiday);
  });
  let msg;
  if (holiday || dayIdx === 0) msg = T("오늘은 휴무입니다.");
  else if (dayIdx === 6) msg = mins < 540 ? T("오늘은 09:00에 진료를 시작합니다.") : mins < 750 ? T("지금 진료 중입니다 · 접수마감 12:30") : T("오늘 진료가 종료되었습니다.");
  else if (mins < 540) msg = T("오늘은 09:00에 진료를 시작합니다.");
  else if (mins >= 750 && mins < 840) msg = T("지금은 점심시간입니다 · 14:00 진료 재개");
  else if (mins < 1080) msg = T("지금 진료 중입니다 · 접수마감 18:00");
  else msg = T("오늘 진료가 종료되었습니다.");
  status.textContent = msg;
})();
