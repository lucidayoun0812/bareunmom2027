(() => {
  "use strict";
  const T = window.BM_T || ((s, v) => { if (v) for (const k in v) s = s.split("{" + k + "}").join(v[k]); return s; });
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ================= 진료 규칙 ================= */
  // 요일별 진료시간 · 점심 · 휴진일 · 저장소는 js/store.js (관리자 페이지와 공유)
  const S = window.BMStore;
  const TZ = "Asia/Seoul";
  const OPEN_DAYS = 60;            // 오늘부터 60일까지 예약 가능
  const LEAD_MIN = 30;             // 당일은 지금 + 30분 이후만
  const { LUNCH, pad, toHM, dow, slotsFor, isClosed } = S;
  const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

  function seoulNow() {
    const p = new Intl.DateTimeFormat("en-CA", {
      timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date()).reduce((o, x) => ((o[x.type] = x.value), o), {});
    return { y: +p.year, m: +p.month, d: +p.day, mins: +p.hour * 60 + +p.minute, key: `${p.year}-${p.month}-${p.day}` };
  }
  const addDays = (key, n) => { const [y, m, d] = key.split("-").map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()); };

  const now = seoulNow();
  const TODAY = now.key;
  const LAST = addDays(TODAY, OPEN_DAYS);

  function isReservable(key) {
    if (key < TODAY || key > LAST || isClosed(key)) return false;
    if (key === TODAY) return slotsFor(key).some((t) => t >= seoulNow().mins + LEAD_MIN);
    return true;
  }

  /* ========== 예약 저장소 (js/store.js: Supabase 또는 시안 모드) ========== */
  const wait = (ms) => (S.live ? Promise.resolve() : new Promise((r) => setTimeout(r, ms)));
  const api = {
    async slotAvailability(date) {
      await wait(350);
      return S.reservations.fetchTaken(date);
    },
    async submitReservation(data) {
      await wait(900);
      if (data.website) return { ok: true };           // 스팸 로봇은 조용히 무시
      const { website, consent, ...rest } = data;
      return S.reservations.submit(rest);
    },
  };

  /* ================= 상태 ================= */
  const state = { date: null, time: null, concern: null, viewY: now.y, viewM: now.m };

  /* ================= 달력 ================= */
  const monthsEl = $("#cal-months");
  const prevBtn = $("#cal-prev");
  const nextBtn = $("#cal-next");
  const mq = window.matchMedia("(min-width: 760px)");
  const DOW = (window.BM_FMT && BM_FMT.dow) || ["일", "월", "화", "수", "목", "금", "토"];
  const monthIndex = (y, m) => y * 12 + (m - 1);
  const firstIdx = monthIndex(now.y, now.m);
  const lastIdx = monthIndex(+LAST.slice(0, 4), +LAST.slice(5, 7));

  function renderMonth(y, m) {
    const wrap = document.createElement("div");
    wrap.className = "cal__month";
    const title = document.createElement("p");
    title.className = "cal__month-title";
    title.textContent = window.BM_FMT ? BM_FMT.month(y, m) : `${y}년 ${m}월`;
    title.id = `cal-${y}-${m}`;
    const grid = document.createElement("div");
    grid.className = "cal__grid";
    grid.setAttribute("role", "group");
    grid.setAttribute("aria-labelledby", title.id);
    DOW.forEach((d, i) => {
      const el = document.createElement("span");
      el.className = "cal__dow" + (i === 0 ? " cal__dow--sun" : "");
      el.textContent = d;
      el.setAttribute("aria-hidden", "true");
      grid.appendChild(el);
    });
    const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    for (let i = 0; i < first; i++) grid.appendChild(document.createElement("span"));
    for (let d = 1; d <= days; d++) {
      const key = ymd(y, m, d);
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cal__day" + (key === TODAY ? " is-today" : "");
      b.textContent = d;
      b.dataset.date = key;
      const ok = isReservable(key);
      b.disabled = !ok;
      b.setAttribute("aria-pressed", String(state.date === key));
      const label = window.BM_FMT ? BM_FMT.dayLong(m, d, dow(key)) : `${m}월 ${d}일 ${DOW[dow(key)]}요일`;
      b.setAttribute("aria-label", ok ? label : `${label}, ${T("예약 불가")}${isClosed(key) ? ` (${T("휴무")})` : ""}`);
      b.addEventListener("click", () => pickDate(key));
      grid.appendChild(b);
    }
    wrap.append(title, grid);
    return wrap;
  }
  function renderCalendar() {
    const count = mq.matches ? 2 : 1;
    let idx = monthIndex(state.viewY, state.viewM);
    idx = Math.max(firstIdx, Math.min(idx, lastIdx - count + 1));
    if (idx < firstIdx) idx = firstIdx;
    state.viewY = Math.floor(idx / 12); state.viewM = (idx % 12) + 1;
    monthsEl.innerHTML = "";
    for (let i = 0; i < count; i++) {
      const k = idx + i;
      if (k > lastIdx) break;
      monthsEl.appendChild(renderMonth(Math.floor(k / 12), (k % 12) + 1));
    }
    prevBtn.disabled = idx <= firstIdx;
    nextBtn.disabled = idx + count - 1 >= lastIdx;
  }
  const shift = (n) => {
    const idx = monthIndex(state.viewY, state.viewM) + n;
    state.viewY = Math.floor(idx / 12); state.viewM = (idx % 12) + 1;
    renderCalendar();
  };
  prevBtn.addEventListener("click", () => shift(-1));
  nextBtn.addEventListener("click", () => shift(1));
  mq.addEventListener("change", renderCalendar);

  /* ================= 시간 ================= */
  const slotsEl = $("#slots");
  const hint = $("#slot-hint");
  const grayNote = $("#slot-gray");
  let reqId = 0;

  async function pickDate(key) {
    state.date = key;
    state.time = null;
    clearError();
    $$(".cal__day").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.date === key)));
    updateSummary();
    await loadSlots();
  }
  async function loadSlots() {
    const key = state.date;
    const my = ++reqId;
    hint.hidden = false;
    hint.textContent = T("예약 가능 시간을 확인하고 있습니다.");
    slotsEl.classList.add("is-loading");
    const res = await api.slotAvailability(key);
    if (my !== reqId) return; // 그 사이 다른 날짜를 골랐으면 무시
    slotsEl.classList.remove("is-loading");
    if (!res.ok) {
      slotsEl.innerHTML = "";
      hint.textContent = T("시간을 불러오지 못했습니다. 잠시 후 다시 시도하시거나 전화로 문의해 주세요.");
      return;
    }
    const minStart = key === TODAY ? seoulNow().mins + LEAD_MIN : -1;
    const all = slotsFor(key);
    slotsEl.innerHTML = "";
    let anyGray = false, anyOpen = false;
    const groups = [[T("오전"), all.filter((t) => t < LUNCH[0])], [T("오후"), all.filter((t) => t >= LUNCH[0])]];
    for (const [name, list] of groups) {
      if (!list.length) continue;
      const g = document.createElement("p");
      g.className = "slots__group";
      g.textContent = name;
      slotsEl.appendChild(g);
      for (const t of list) {
        const hm = toHM(t);
        const b = document.createElement("button");
        b.type = "button";
        b.className = "slot";
        b.textContent = hm;
        b.setAttribute("role", "radio");
        b.setAttribute("aria-checked", "false");
        const blocked = t < minStart || res.blocked.includes(hm);
        b.disabled = blocked;
        if (blocked) { anyGray = true; b.setAttribute("aria-label", `${hm} ${T("예약 불가")}`); } else anyOpen = true;
        b.addEventListener("click", () => pickTime(hm));
        slotsEl.appendChild(b);
      }
    }
    grayNote.hidden = !anyGray;
    if (anyOpen) hint.hidden = true;
    else hint.textContent = T("이 날은 남은 시간이 없습니다. 다른 날짜를 선택해 주세요.");
  }
  function pickTime(hm) {
    state.time = hm;
    clearError();
    $$(".slot").forEach((b) => b.setAttribute("aria-checked", String(b.textContent === hm)));
    updateSummary();
  }

  /* ================= 진료 분야 (다시 누르면 해제) ================= */
  $$("#concerns .chip-btn").forEach((b) => {
    b.addEventListener("click", () => {
      const v = b.dataset.value;
      state.concern = state.concern === v ? null : v;
      $$("#concerns .chip-btn").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.value === state.concern)));
    });
  });

  /* ================= 입력 ================= */
  const form = $("#rsv-form");
  const nameEl = $("#f-name");
  const phoneEl = $("#f-phone");
  const wishEl = $("#f-wish");
  const consentEl = $("#f-consent");
  phoneEl.addEventListener("input", () => {
    const d = phoneEl.value.replace(/\D/g, "").slice(0, 11);
    phoneEl.value = d.length < 4 ? d : d.length < 8 ? `${d.slice(0, 3)}-${d.slice(3)}` : d.length < 11 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
  });
  wishEl.addEventListener("input", () => { $("#wish-count").textContent = wishEl.value.length; });

  function fmtDate(key) {
    const [y, m, d] = key.split("-").map(Number);
    return window.BM_FMT ? BM_FMT.date(y, m, d, dow(key)) : `${y}년 ${m}월 ${d}일 (${DOW[dow(key)]})`;
  }
  function updateSummary() {
    const v = $("#summary-value");
    if (!state.date) v.textContent = T("날짜와 시간을 선택해 주세요.");
    else v.textContent = `${fmtDate(state.date)} ${state.time ?? T("· 시간을 선택해 주세요")}`;
  }

  /* ================= 오류 ================= */
  const errBox = $("#form-error");
  function clearError() {
    errBox.hidden = true; errBox.innerHTML = "";
    $$(".has-error").forEach((e) => e.classList.remove("has-error"));
  }
  function showError(msg, el, withPhone) {
    errBox.innerHTML = "";
    const p = document.createElement("p");
    p.textContent = msg;
    errBox.appendChild(p);
    if (withPhone) {
      const a = document.createElement("a");
      a.href = "tel:0432383328"; a.textContent = "043-238-3328";
      errBox.appendChild(a);
    }
    errBox.hidden = false;
    if (el) {
      el.classList.add("has-error");
      el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    }
  }

  /* ================= 전송 ================= */
  const submitBtn = $("#submit-btn");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearError();
    const phone = phoneEl.value.replace(/\D/g, "");
    if (!state.date || !state.time) return showError(T("예약 날짜와 시간을 선택해 주세요."), (state.date ? slotsEl : monthsEl).closest(".field"));
    if (!nameEl.value.trim()) { nameEl.focus(); return showError(T("이름을 입력해 주세요."), nameEl.closest(".input")); }
    if (!/^01\d{8,9}$/.test(phone)) { phoneEl.focus(); return showError(T("휴대폰 번호를 정확히 입력해 주세요. (예: 010-1234-5678)"), phoneEl.closest(".input")); }
    if (!consentEl.checked) { consentEl.focus(); return showError(T("개인정보 수집 · 이용에 동의해 주셔야 예약 요청을 보낼 수 있습니다."), consentEl.closest(".field")); }

    submitBtn.disabled = true;
    submitBtn.textContent = T("보내는 중");
    const data = {
      visit: form.visit.value, name: nameEl.value.trim().slice(0, 40), phone,
      date: state.date, time: state.time, concern: state.concern ?? undefined,
      wish: wishEl.value.trim().slice(0, 300) || undefined, consent: true, website: form.website.value,
    };
    let res;
    try { res = await api.submitReservation(data); } catch (err) { res = { ok: false, error: "failed" }; }
    submitBtn.disabled = false;
    submitBtn.textContent = T("예약 요청 보내기");

    if (res.ok) return showDone(data);
    if (res.error === "slotTaken") {
      state.time = null;
      updateSummary();
      await loadSlots();
      return showError(T("방금 다른 분이 같은 시간을 예약했습니다. 다른 시간을 선택해 주세요."), slotsEl.closest(".field"));
    }
    if (res.error === "tooMany") return showError(T("같은 번호로 이미 여러 건의 예약이 접수되어 있습니다. 추가 예약 · 변경은 전화(043-238-3328)로 부탁드립니다."), null, true);
    if (res.error === "invalid") {
      state.time = null;
      updateSummary();
      await loadSlots();
      return showError(T("선택하신 시간은 예약할 수 없습니다. 다른 시간을 선택해 주세요."), slotsEl.closest(".field"));
    }
    showError(T("예약 요청을 보내지 못했습니다. 잠시 후 다시 시도하시거나 전화로 예약해 주세요."), null, true);
  });

  /* ================= 완료 ================= */
  const done = $("#done");
  function showDone(d) {
    $("#done-when").textContent = `${fmtDate(d.date)} ${d.time} · ${T(d.visit === "first" ? "초진" : "재진")}`;
    form.hidden = true;
    done.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => done.classList.add("is-in")));
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  }
  $("#again-btn").addEventListener("click", () => {
    form.reset();
    Object.assign(state, { date: null, time: null, concern: null });
    $$("#concerns .chip-btn").forEach((x) => x.setAttribute("aria-pressed", "false"));
    $("#wish-count").textContent = "0";
    slotsEl.innerHTML = ""; grayNote.hidden = true;
    hint.hidden = false; hint.textContent = T("먼저 날짜를 선택해 주세요.");
    renderCalendar(); updateSummary(); clearError();
    done.classList.remove("is-in"); done.hidden = true; form.hidden = false;
    window.scrollTo({ top: 0 });
  });

  /* ================= 공통: 등장 효과 · 메뉴 ================= */
  const io = new IntersectionObserver((ens) => ens.forEach((en) => {
    if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
  }), { rootMargin: "0px 0px -80px 0px" });
  $$("[data-reveal]").forEach((el) => io.observe(el));

  const burger = $("#burger"), menu = $("#mobile-menu"), topbar = $("#topbar");
  function setMenu(open) {
    burger.setAttribute("aria-expanded", String(open));
    burger.setAttribute("aria-label", T(open ? "메뉴 닫기" : "메뉴 열기"));
    topbar.classList.toggle("menu-open", open);
    document.body.classList.toggle("is-locked", open);
    if (open) { menu.hidden = false; requestAnimationFrame(() => menu.classList.add("is-open")); }
    else { menu.classList.remove("is-open"); setTimeout(() => { if (!menu.classList.contains("is-open")) menu.hidden = true; }, 500); }
  }
  burger.addEventListener("click", () => setMenu(burger.getAttribute("aria-expanded") !== "true"));
  $$("a", menu).forEach((a) => a.addEventListener("click", () => setMenu(false)));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !menu.hidden) setMenu(false); });

  // 진료과목 페이지에서 넘어온 경우 진료 분야 미리 선택 (?concern=disc)
  const pre = new URLSearchParams(location.search).get("concern");
  const preBtn = pre && $(`#concerns .chip-btn[data-value="${CSS.escape(pre)}"]`);
  if (preBtn) preBtn.click();

  $("#year").textContent = new Date().getFullYear();
  if (S.live) { const n = $(".demo-note"); if (n) n.hidden = true; }
  renderCalendar();
  // 휴진일을 불러온 뒤 달력을 다시 그림 (운영 모드)
  S.closed.load().then(() => renderCalendar());
})();
