/* 관리자 · 진료 전 설문 접수함 (운영 모드 전용, supabase/surveys.sql) */
(() => {
  "use strict";
  const S = window.BMStore;
  if (!S || !S.live || !S.surveys) return;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const k in attrs) {
      if (attrs[k] == null || attrs[k] === false) continue;
      if (k.startsWith("on")) el.addEventListener(k.slice(2), attrs[k]);
      else if (k === "class") el.className = attrs[k];
      else el.setAttribute(k, attrs[k]);
    }
    kids.flat().forEach((c) => c != null && el.append(c));
    return el;
  };
  const TITLE = { body: "체질 설문", diet: "다이어트 설문", pain: "통증 설문", car: "교통사고 설문", rhin: "비염 설문" };
  const stamp = (iso) => new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
  const dayOf = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(iso));
  const fmtPhone = (p) => (p || "").replace(/^(\d{3})(\d{3,4})(\d{4})$/, "$1-$2-$3");
  const toast = (msg) => { const t = $("#toast"); t.textContent = msg; t.classList.add("is-on"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("is-on"), 2600); };

  const adm = $("#adm"), listEl = $("#sv-list"), badge = $("#sv-todo-count");
  let all = [], filter = "todo", q = "";
  const test = { todo: (r) => !r.done, all: () => true };
  Object.keys(TITLE).forEach((k) => { test[k] = (r) => r.survey === k; });

  async function load() {
    const res = await S.surveys.list();
    if (!res.ok) { toast("설문을 불러오지 못했습니다."); return false; }
    all = res.items;
    $$("#sv-filter [data-f]").forEach((b) => { $("em", b).textContent = all.filter(test[b.dataset.f]).length; });
    const n = all.filter(test.todo).length;
    badge.textContent = n; badge.hidden = !n;
    render();
    return true;
  }

  // 같은 전화번호의 예약: 설문을 낸 날 이후 가장 가까운 예약
  function booking(r) {
    if (!r.phone) return null;
    const day = dayOf(r.created_at);
    return S.reservations.all().filter((x) => x.phone === r.phone && x.status !== "canceled" && x.date >= day)
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0] || null;
  }

  function card(r) {
    const act = async (fn, msg) => { const res = await fn(); if (!res.ok) return toast("처리하지 못했습니다. 잠시 후 다시 시도해 주세요."); toast(msg); await load(); };
    const bk = booking(r);
    const copy = h("button", { type: "button", class: "mini mini--ok", onclick: async () => {
      try { await navigator.clipboard.writeText(r.summary); toast("복사했습니다. 차트에 붙여 넣으세요."); }
      catch (e) { toast("복사하지 못했습니다. 내용을 직접 선택해 복사해 주세요."); }
    } }, "차트용 복사");
    return h("article", { class: "sv-card" + (r.done ? " is-done" : "") },
      h("p", { class: "sv-card__h" }, h("strong", {}, r.name), r.phone ? h("a", { href: "tel:" + r.phone }, fmtPhone(r.phone)) : null,
        h("span", { class: "tag" }, TITLE[r.survey] || r.survey), h("span", { class: "muted" }, stamp(r.created_at))),
      bk ? h("p", { class: "sv-card__bk" }, `연결된 예약: ${Number(bk.date.slice(5, 7))}월 ${Number(bk.date.slice(8))}일 ${bk.time} · ${bk.visit === "again" ? "재진" : "초진"}`) : null,
      (r.flags || []).length ? h("p", { class: "sv-card__fl" }, h("b", {}, "확인 필요"), r.flags.map((f) => h("span", {}, f))) : null,
      h("pre", { class: "sv-card__s" }, r.summary),
      h("div", { class: "rv-adm__btns" }, copy,
        h("button", { type: "button", class: "mini", onclick: () => act(() => S.surveys.setDone(r.id, !r.done), r.done ? "대기로 되돌렸습니다." : "차트 입력 완료로 표시했습니다.") }, r.done ? "대기로 되돌리기" : "차트 입력 완료"),
        h("button", { type: "button", class: "mini mini--danger", onclick: () => {
          if (confirm(`${r.name}님의 설문을 완전히 삭제할까요? 되돌릴 수 없습니다.`)) act(() => S.surveys.remove(r.id), "설문을 삭제했습니다.");
        } }, "삭제")));
  }

  function render() {
    const dq = q.replace(/\D/g, "");
    const rows = all.filter(test[filter]).filter((r) => !q || r.name.includes(q) || (dq && (r.phone || "").includes(dq)));
    listEl.replaceChildren(...(rows.length ? rows.map(card)
      : [h("p", { class: "empty" }, q ? "찾는 설문이 없습니다." : filter === "todo" ? "차트 입력을 기다리는 설문이 없습니다." : "아직 접수된 설문이 없습니다.")]));
  }

  $$("#sv-filter [data-f]").forEach((b) => b.addEventListener("click", () => {
    filter = b.dataset.f;
    $$("#sv-filter [data-f]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    render();
  }));
  $("#sv-q").addEventListener("input", (e) => { q = e.target.value.trim(); render(); });
  $("#sv-reload").addEventListener("click", async () => { if (await load()) toast("최신 설문을 불러왔습니다."); });
  document.addEventListener("bm-admin-tab", (e) => { if (e.detail === "surveys") load(); });

  // 관리자 화면이 열리면 불러오고 1분마다 새 설문 확인 · 로그아웃하면 화면에서 지움
  const start = () => {
    if (!adm.hidden) { $("#tab-btn-surveys").hidden = false; load(); } else { all = []; listEl.replaceChildren(); }
  };
  new MutationObserver(start).observe(adm, { attributes: true, attributeFilter: ["hidden"] });
  start();
  setInterval(() => { if (!adm.hidden && !document.hidden) load(); }, 60000);
})();
