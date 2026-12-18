(() => {
  "use strict";
  const S = window.BMStore;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  // 안전하게 요소 만들기 (사용자 입력은 항상 textContent로)
  function h(tag, attrs = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    kids.flat().forEach((c) => c != null && el.append(c instanceof Node ? c : String(c)));
    return el;
  }

  const LABEL = {
    status: { requested: "확인 대기", confirmed: "확정", changed: "변경됨", canceled: "취소" },
    visit: { first: "초진", again: "재진" },
    concern: {
      unsure: "잘 모르겠음", pain: "근골격계 통증 · 초음파", disc: "디스크 · 협착증", sports: "스포츠 손상",
      traffic: "교통사고", industrial: "산재", "herbal-insurance": "건강보험 한약", diet: "다이어트",
      growth: "성장", fertility: "난임 · 산후보약", gongjindan: "공진단",
    },
  };
  const DOW = ["일", "월", "화", "수", "목", "금", "토"];

  /* ---------- 날짜 (서울 기준) ---------- */
  const todayKey = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const addDays = (key, n) => {
    const [y, m, d] = key.split("-").map(Number);
    const t = new Date(Date.UTC(y, m - 1, d + n));
    return `${t.getUTCFullYear()}-${S.pad(t.getUTCMonth() + 1)}-${S.pad(t.getUTCDate())}`;
  };
  const fmtDay = (key) => { const [, m, d] = key.split("-").map(Number); return `${m}월 ${d}일 (${DOW[S.dow(key)]})`; };
  const fmtPhone = (p) => (p || "").replace(/^(\d{3})(\d{3,4})(\d{4})$/, "$1-$2-$3");
  const fmtStamp = (iso) => {
    if (!iso) return "";
    return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
  };

  /* ---------- 알림 ---------- */
  const toastEl = $("#toast");
  let toastT;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("is-on");
    clearTimeout(toastT);
    toastT = setTimeout(() => toastEl.classList.remove("is-on"), 2600);
  }

  /* ---------- 입장 ---------- */
  const gate = $("#gate"), adm = $("#adm");
  async function loadAll() {
    const [a, b] = await Promise.all([S.reservations.load(), S.closed.load()]);
    if (!a.ok || !b.ok) toast("예약을 불러오지 못했습니다. 잠시 후 ‘새로고침’을 눌러 주세요.");
  }
  async function enter() {
    gate.hidden = true; adm.hidden = false;
    if (!S.live) { try { sessionStorage.setItem("bm-admin", "1"); } catch (e) {} }
    await loadAll();
    render(); renderClosed();
  }
  $("#gate-enter").addEventListener("click", enter);

  // 운영 모드(Supabase): 관리자 계정 로그인
  if (S.live) {
    $("#gate-demo").hidden = true;
    $("#gate-login").hidden = false;
    $("#adm-demo").hidden = true;
    $("#seed").hidden = true;
    $("#clear").hidden = true;
    $("#reload").hidden = false;
    $("#logout").hidden = false;
    $("#adm-badge").textContent = "관리자";
    $("#adm-badge").classList.add("is-live");
  }
  $("#gate-login").addEventListener("submit", async (e) => {
    e.preventDefault();
    const gErr = $("#g-err"), btn = $("#g-submit");
    const email = $("#g-email").value.trim(), pw = $("#g-pw").value;
    gErr.hidden = true;
    if (!email || !pw) { gErr.textContent = "이메일과 비밀번호를 입력해 주세요."; gErr.hidden = false; return; }
    btn.disabled = true; btn.textContent = "확인 중";
    const res = await S.auth.signIn(email, pw);
    btn.disabled = false; btn.textContent = "로그인";
    if (!res.ok) {
      gErr.textContent = res.error === "wrong" ? "이메일 또는 비밀번호가 맞지 않습니다."
        : res.error === "notAdmin" ? "관리자로 등록되지 않은 계정입니다."
        : "로그인하지 못했습니다. 잠시 후 다시 시도해 주세요.";
      gErr.hidden = false;
      return;
    }
    $("#g-pw").value = "";
    enter();
  });
  $("#logout").addEventListener("click", async () => {
    await S.auth.signOut();
    adm.hidden = true; gate.hidden = false;
    $("#g-pw").value = "";
  });
  $("#reload").addEventListener("click", async () => { await loadAll(); render(); renderClosed(); toast("최신 예약을 불러왔습니다."); });

  /* ---------- 탭 ---------- */
  $$(".adm__tabs [data-tab]").forEach((b) => b.addEventListener("click", () => {
    $$(".adm__tabs [data-tab]").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
    $$(".adm__main > [role='tabpanel']").forEach((p) => { p.hidden = p.id !== `tab-${b.dataset.tab}`; });
    document.dispatchEvent(new CustomEvent("bm-admin-tab", { detail: b.dataset.tab }));
  }));

  /* ---------- 예약 목록 ---------- */
  const state = { status: "all", period: "upcoming", q: "" };

  function inPeriod(r, today) {
    switch (state.period) {
      case "today": return r.date === today;
      case "tomorrow": return r.date === addDays(today, 1);
      case "week": return r.date >= today && r.date <= addDays(today, 6);
      case "past": return r.date < today;
      case "upcoming": return r.date >= today;
      default: return true;
    }
  }

  function render() {
    const today = todayKey();
    const all = S.reservations.all();

    // 통계
    const active = (r) => S.ACTIVE.includes(r.status);
    const stats = [
      { label: "오늘 예약", n: all.filter((r) => r.date === today && active(r)).length, go: () => setFilter("all", "today") },
      { label: "확인 대기", n: all.filter((r) => r.status === "requested" && r.date >= today).length, alert: true, go: () => setFilter("requested", "upcoming") },
      { label: "7일 안 예약", n: all.filter((r) => r.date >= today && r.date <= addDays(today, 6) && active(r)).length, go: () => setFilter("all", "week") },
      { label: "전체 예약", n: all.length, go: () => setFilter("all", "all") },
    ];
    $("#stats").replaceChildren(...stats.map((s) =>
      h("button", { type: "button", class: "stat" + (s.alert && s.n ? " stat--alert" : ""), onclick: s.go },
        h("p", { class: "stat__label" }, s.label), h("p", { class: "stat__num" }, s.n))));

    // 기간 · 검색 적용 후 상태별 개수
    const q = state.q.replace(/-/g, "").trim();
    const base = all.filter((r) => inPeriod(r, today) && (!q || r.name.includes(q) || (r.phone || "").includes(q)));
    const counts = { all: base.length };
    Object.keys(LABEL.status).forEach((k) => (counts[k] = base.filter((r) => r.status === k).length));
    $("#status-filter").replaceChildren(...["all", ...Object.keys(LABEL.status)].map((k) =>
      h("button", { type: "button", "aria-pressed": String(state.status === k), onclick: () => { state.status = k; render(); } },
        k === "all" ? "전체" : LABEL.status[k], h("em", {}, counts[k]))));

    const list = base.filter((r) => state.status === "all" || r.status === state.status)
      .sort((a, b) => (state.period === "past" ? -1 : 1) * (a.date.localeCompare(b.date) || a.time.localeCompare(b.time)));

    const wrap = $("#res-list");
    if (!list.length) {
      wrap.replaceChildren(h("p", { class: "empty" }, all.length ? "조건에 맞는 예약이 없습니다." : (S.live ? "아직 예약이 없습니다. 홈페이지에서 예약 요청이 들어오면 여기에 표시됩니다." : "아직 예약이 없습니다. 예약 페이지에서 시험 예약을 하거나 ‘샘플 예약 넣기’를 눌러 보세요.")));
      return;
    }
    const days = new Map();
    list.forEach((r) => { if (!days.has(r.date)) days.set(r.date, []); days.get(r.date).push(r); });
    wrap.replaceChildren(...[...days].map(([date, rows]) =>
      h("section", { class: "res-day" },
        h("header", { class: "res-day__head" },
          h("h3", {}, fmtDay(date)),
          date === today ? h("em", { class: "is-today" }, "오늘") : null,
          h("span", {}, `${rows.filter(active).length}건`),
          S.closed.has(date) ? h("span", { class: "warn" }, "· 휴진일로 설정된 날입니다") : null),
        rows.map(row))));
  }

  function row(r) {
    const act = [];
    if (r.status === "requested") act.push(h("button", { type: "button", class: "mini mini--ok", onclick: () => setStatus(r, "confirmed") }, "확정"));
    if (r.status !== "canceled") {
      act.push(h("button", { type: "button", class: "mini", onclick: () => openChange(r) }, "변경"));
      act.push(h("button", { type: "button", class: "mini mini--danger", onclick: () => cancel(r) }, "취소"));
    } else {
      act.push(h("button", { type: "button", class: "mini", onclick: () => restore(r) }, "되돌리기"));
      act.push(h("button", { type: "button", class: "mini mini--danger", onclick: () => remove(r) }, "삭제"));
    }
    return h("article", { class: "res" + (r.status === "canceled" ? " is-canceled" : "") },
      h("p", { class: "res__time" }, r.time),
      h("div", { class: "res__who" },
        h("strong", {}, r.name),
        h("a", { href: `tel:${r.phone}` }, fmtPhone(r.phone)),
        h("span", { class: "tag" }, LABEL.visit[r.visit] || "초진"),
        h("span", { class: "tag" + (r.source === "phone" ? " tag--phone" : "") }, r.source === "phone" ? "전화" : "온라인")),
      h("div", { class: "res__info" },
        r.concern ? h("span", {}, LABEL.concern[r.concern] || r.concern) : h("span", { class: "muted" }, "분야 선택 안 함"),
        h("span", { class: "muted" }, ` · 접수 ${fmtStamp(r.created_at)}`),
        r.wish ? h("span", { class: "wish" }, r.wish) : null),
      h("div", { class: "res__act" }, h("span", { class: `st st--${r.status}` }, LABEL.status[r.status]), act));
  }

  function setFilter(status, period) {
    state.status = status; state.period = period;
    $("#period").value = period;
    render();
  }
  async function setStatus(r, status, msg) {
    const res = await S.reservations.update(r.id, { status });
    if (!res.ok) return toast(res.error === "slotTaken" ? "그 시간에는 이미 다른 예약이 있습니다." : "저장하지 못했습니다.");
    render();
    toast(msg || `${r.name}님 예약을 ‘${LABEL.status[status]}’으로 바꿨습니다.`);
  }
  function cancel(r) {
    if (!confirm(`${fmtDay(r.date)} ${r.time} ${r.name}님 예약을 취소할까요?\n취소하면 그 시간은 다시 예약할 수 있게 열립니다.`)) return;
    setStatus(r, "canceled");
  }
  function restore(r) { setStatus(r, "requested", "예약을 ‘확인 대기’로 되돌렸습니다."); }
  async function remove(r) {
    if (!confirm(`${r.name}님 예약 기록을 완전히 삭제할까요? 되돌릴 수 없습니다.`)) return;
    const res = await S.reservations.remove(r.id);
    if (!res.ok) return toast("삭제하지 못했습니다.");
    render();
    toast("예약 기록을 삭제했습니다.");
  }

  $("#period").addEventListener("change", (e) => { state.period = e.target.value; render(); });
  $("#q").addEventListener("input", (e) => { state.q = e.target.value; render(); });

  /* ---------- 변경 · 전화 예약 대화상자 ---------- */
  const dlg = $("#dlg");
  const dDate = $("#d-date"), dTime = $("#d-time"), dErr = $("#dlg-err");
  let editing = null; // 변경 중인 예약 (없으면 전화 예약 추가)

  function fillTimes(keep) {
    const date = dDate.value;
    dTime.replaceChildren();
    if (!date) return;
    if (S.isClosed(date)) {
      dTime.append(h("option", { value: "" }, "휴진일입니다"));
      return;
    }
    const taken = S.reservations.takenTimes(date, editing && editing.id);
    S.slotsFor(date).map(S.toHM).forEach((t) => {
      const busy = taken.includes(t);
      dTime.append(h("option", { value: t, disabled: busy }, busy ? `${t} (예약 있음)` : t));
    });
    if (keep && !taken.includes(keep)) dTime.value = keep;
    else { const free = [...dTime.options].find((o) => !o.disabled); if (free) dTime.value = free.value; }
  }
  dDate.addEventListener("change", () => fillTimes(dTime.value));

  function openDialog() {
    dErr.hidden = true;
    dDate.min = todayKey();
    dlg.showModal();
  }
  function openChange(r) {
    editing = r;
    dlg.classList.add("is-change");
    $("#dlg-title").textContent = `${r.name}님 예약 변경`;
    $("#dlg-ok").textContent = "변경 저장";
    dDate.value = r.date;
    fillTimes(r.time);
    openDialog();
  }
  $("#add-phone").addEventListener("click", () => {
    editing = null;
    dlg.classList.remove("is-change");
    $("#dlg-title").textContent = "전화 예약 추가";
    $("#dlg-ok").textContent = "예약 추가";
    $("#d-name").value = ""; $("#d-phone").value = ""; $("#d-wish").value = ""; $("#d-visit").value = "first";
    dDate.value = todayKey();
    fillTimes();
    openDialog();
  });
  $("#dlg-cancel").addEventListener("click", () => dlg.close());
  $("#d-phone").addEventListener("input", (e) => {
    const d = e.target.value.replace(/\D/g, "").slice(0, 11);
    e.target.value = d.length < 4 ? d : d.length < 8 ? `${d.slice(0, 3)}-${d.slice(3)}` : d.length < 11 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
  });

  $("#dlg-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = (m) => { dErr.textContent = m; dErr.hidden = false; };
    const date = dDate.value, time = dTime.value;
    if (!date || !time) return err("날짜와 시간을 선택해 주세요.");
    let res;
    if (editing) {
      if (date === editing.date && time === editing.time) return dlg.close();
      res = await S.reservations.update(editing.id, { date, time, status: "changed" });
    } else {
      const name = $("#d-name").value.trim();
      const phone = $("#d-phone").value.replace(/\D/g, "");
      if (!name) return err("이름을 입력해 주세요.");
      if (!/^0\d{8,10}$/.test(phone)) return err("전화번호를 확인해 주세요.");
      res = await S.reservations.add({ name, phone, date, time, visit: $("#d-visit").value, wish: $("#d-wish").value.trim() || undefined, source: "phone", status: "confirmed" });
    }
    if (!res.ok) return err(res.error === "slotTaken" ? "그 시간에는 이미 다른 예약이 있습니다." : "저장하지 못했습니다.");
    dlg.close();
    render();
    toast(editing ? `${fmtDay(date)} ${time}으로 변경했습니다. 환자에게 연락해 주세요.` : "전화 예약을 추가했습니다. 그 시간은 온라인 예약에서 막힙니다.");
  });

  /* ---------- CSV ---------- */
  $("#export").addEventListener("click", () => {
    const rows = S.reservations.all().sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
    if (!rows.length) return toast("내보낼 예약이 없습니다.");
    const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const head = ["날짜", "시간", "이름", "연락처", "방문", "진료 분야", "요청사항", "상태", "경로", "접수 시각"];
    const lines = rows.map((r) => [r.date, r.time, r.name, fmtPhone(r.phone), LABEL.visit[r.visit] || "", LABEL.concern[r.concern] || "", r.wish || "", LABEL.status[r.status], r.source === "phone" ? "전화" : "온라인", fmtStamp(r.created_at)].map(cell).join(","));
    const blob = new Blob(["﻿" + [head.map(cell).join(","), ...lines].join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = h("a", { href: URL.createObjectURL(blob), download: `바른몸_예약_${todayKey()}.csv` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  /* ---------- 시안 데이터 ---------- */
  $("#seed").addEventListener("click", async () => {
    const t = todayKey();
    const nextOpen = (from) => { let k = from; while (S.isClosed(k)) k = addDays(k, 1); return k; };
    const d1 = nextOpen(addDays(t, 1)), d2 = nextOpen(addDays(d1, 1)), d3 = nextOpen(addDays(d2, 1));
    const samples = [
      { name: "김예시", phone: "01011112222", date: d1, time: "09:30", visit: "first", concern: "disc", wish: "허리 통증이 2주째 계속됩니다. MRI CD 가져갈게요." },
      { name: "이샘플", phone: "01033334444", date: d1, time: "14:00", visit: "again", concern: "traffic", status: "confirmed" },
      { name: "박테스트", phone: "01055556666", date: d2, time: "10:00", visit: "first", concern: "pain", wish: "오른쪽 어깨를 들 때 아파요." },
      { name: "최시안", phone: "0432000000", date: d2, time: "16:30", visit: "again", source: "phone", status: "confirmed" },
      { name: "정데모", phone: "01077778888", date: d3, time: "11:00", visit: "first", concern: "growth" },
    ];
    let n = 0;
    for (const s of samples) { if ((await S.reservations.add({ source: "web", ...s })).ok) n++; }
    render();
    toast(`샘플 예약 ${n}건을 넣었습니다.`);
  });
  $("#clear").addEventListener("click", async () => {
    if (S.live) return;
    if (!confirm("이 브라우저에 저장된 시안 예약과 휴진일을 모두 지울까요?")) return;
    S.reservations.save([]);
    for (const c of S.closed.all()) await S.closed.remove(c.date);
    render(); renderClosed();
    toast("시안 데이터를 모두 지웠습니다.");
  });

  /* ---------- 휴진일 ---------- */
  const cDate = $("#closed-date"), cWarn = $("#closed-warn");
  cDate.min = todayKey();
  cDate.addEventListener("change", () => {
    const n = S.reservations.all().filter((r) => r.date === cDate.value && S.ACTIVE.includes(r.status)).length;
    cWarn.hidden = !n;
    cWarn.textContent = n ? `이 날에 예약 ${n}건이 있습니다. 휴진일로 정하면 해당 환자분들께 따로 연락해 변경 · 취소해 주세요.` : "";
  });
  $("#closed-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!cDate.value) return;
    const res = await S.closed.add(cDate.value, $("#closed-reason").value.trim());
    if (!res.ok) return toast("휴진일을 저장하지 못했습니다.");
    const n = S.reservations.all().filter((r) => r.date === cDate.value && S.ACTIVE.includes(r.status)).length;
    toast(n
      ? `${fmtDay(cDate.value)}을 휴진일로 추가했습니다. 이 날 예약 ${n}건은 환자분께 연락해 변경 · 취소해 주세요.`
      : `${fmtDay(cDate.value)}을 휴진일로 추가했습니다.`);
    e.target.reset(); cWarn.hidden = true;
    renderClosed(); render();
  });
  function renderClosed() {
    const list = S.closed.all();
    $("#closed-empty").hidden = list.length > 0;
    $("#closed-list").replaceChildren(...list.map((c) =>
      h("li", {},
        h("span", {}, h("strong", {}, fmtDay(c.date)), c.date.slice(0, 4) !== todayKey().slice(0, 4) ? `${c.date.slice(0, 4)}년 · ` : "", c.reason),
        h("button", { type: "button", class: "mini mini--danger", onclick: async () => { const res = await S.closed.remove(c.date); if (!res.ok) return toast("삭제하지 못했습니다."); renderClosed(); render(); toast("휴진일을 삭제했습니다."); } }, "삭제"))));
  }

  // 이번 창에서 이미 들어왔으면 입장 화면 건너뛰기 (모든 준비가 끝난 뒤 실행)
  if (S.live) {
    S.auth.check().then((res) => { if (res.ok) enter(); });
    // 1분마다 새 예약 확인 (대화상자가 열려 있지 않을 때)
    setInterval(async () => {
      if (adm.hidden || dlg.open || document.hidden) return;
      await loadAll(); render(); renderClosed();
    }, 60000);
  } else {
    let seen = false;
    try { seen = sessionStorage.getItem("bm-admin") === "1"; } catch (e) {}
    if (seen) enter();
  }
})();
